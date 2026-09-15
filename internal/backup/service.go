// Package backup cria cópias consistentes do banco de dados numa pasta
// escolhida pelo usuário e permite restaurá-las.
package backup

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"agrega-musicas/internal/appdir"
	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/settings"

	_ "modernc.org/sqlite"
)

const (
	Interval  = 30 * time.Minute
	KeepFiles = 10
)

var namePattern = regexp.MustCompile(`^data-\d{4}-\d{2}-\d{2}_\d{6}\.db$`)

type Service struct {
	db       *sql.DB
	settings *settings.Store
	dataDir  string
	now      func() time.Time // injetável para testes

	dirty atomic.Bool
	mu    sync.Mutex
}

func NewService(db *sql.DB, st *settings.Store, dataDir string) *Service {
	return &Service{db: db, settings: st, dataDir: dataDir, now: time.Now}
}

func (s *Service) MarkDirty() { s.dirty.Store(true) }

type Status struct {
	Dir             string `json:"dir"`
	LastAt          string `json:"lastAt"`
	LastFile        string `json:"lastFile"`
	LastError       string `json:"lastError"`
	IntervalMinutes int    `json:"intervalMinutes"`
	Keep            int    `json:"keep"`
}

type FileInfo struct {
	Name      string `json:"name"`
	SizeBytes int64  `json:"sizeBytes"`
	CreatedAt string `json:"createdAt"`
}

func (s *Service) Status(ctx context.Context) (Status, error) {
	dir, _, err := s.settings.Get(ctx, "backup.dir")
	if err != nil {
		return Status{}, err
	}
	lastAt, _, err := s.settings.Get(ctx, "backup.last_at")
	if err != nil {
		return Status{}, err
	}
	lastFile, _, err := s.settings.Get(ctx, "backup.last_file")
	if err != nil {
		return Status{}, err
	}
	lastError, _, err := s.settings.Get(ctx, "backup.last_error")
	if err != nil {
		return Status{}, err
	}

	return Status{
		Dir:             dir,
		LastAt:          lastAt,
		LastFile:        lastFile,
		LastError:       lastError,
		IntervalMinutes: int(Interval / time.Minute),
		Keep:            KeepFiles,
	}, nil
}

func (s *Service) SetDir(ctx context.Context, dir string) error {
	info, err := os.Stat(dir)
	if err != nil || !info.IsDir() {
		return apperr.Validation(map[string]string{"dir": "Pasta não encontrada"})
	}

	testFile := filepath.Join(dir, ".write-test")
	if err := os.WriteFile(testFile, []byte("x"), 0o644); err != nil {
		return apperr.Validation(map[string]string{"dir": "Sem permissão de escrita nessa pasta"})
	}
	os.Remove(testFile)

	if err := s.settings.Set(ctx, "backup.dir", dir); err != nil {
		return err
	}
	s.MarkDirty()
	return nil
}

// RunNow cria um backup imediatamente, independentemente de haver alterações.
func (s *Service) RunNow(ctx context.Context) (Status, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	dir, _, err := s.settings.Get(ctx, "backup.dir")
	if err != nil {
		return Status{}, err
	}
	if dir == "" {
		return Status{}, apperr.BadRequest("Pasta de backup não configurada")
	}

	if info, statErr := os.Stat(dir); statErr != nil || !info.IsDir() {
		msg := "Pasta de backup não encontrada: " + dir
		_ = s.settings.Set(ctx, "backup.last_error", msg)
		return Status{}, apperr.BadRequest(msg)
	}

	name := "data-" + s.now().Local().Format("2006-01-02_150405") + ".db"

	tmpDir := filepath.Join(s.dataDir, "tmp")
	if err := os.MkdirAll(tmpDir, 0o755); err != nil {
		return s.fail(ctx, err)
	}
	tmpPath := filepath.Join(tmpDir, name)
	os.Remove(tmpPath)
	defer os.Remove(tmpPath)

	if _, err := s.db.ExecContext(ctx, "VACUUM INTO ?", tmpPath); err != nil {
		return s.fail(ctx, err)
	}

	finalPath := filepath.Join(dir, name)
	partPath := finalPath + ".part"
	if err := copyFile(tmpPath, partPath); err != nil {
		return s.fail(ctx, err)
	}
	if err := os.Rename(partPath, finalPath); err != nil {
		return s.fail(ctx, err)
	}

	if err := s.cleanup(dir); err != nil {
		return s.fail(ctx, err)
	}

	nowUTC := s.now().UTC().Format(time.RFC3339)
	if err := s.settings.Set(ctx, "backup.last_at", nowUTC); err != nil {
		return Status{}, err
	}
	if err := s.settings.Set(ctx, "backup.last_file", name); err != nil {
		return Status{}, err
	}
	if err := s.settings.Set(ctx, "backup.last_error", ""); err != nil {
		return Status{}, err
	}
	s.dirty.Store(false)

	return s.Status(ctx)
}

func (s *Service) fail(ctx context.Context, err error) (Status, error) {
	_ = s.settings.Set(ctx, "backup.last_error", err.Error())
	slog.Error("backup falhou", "error", err)
	return Status{}, err
}

func (s *Service) cleanup(dir string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}

	var names []string
	for _, e := range entries {
		if !e.IsDir() && namePattern.MatchString(e.Name()) {
			names = append(names, e.Name())
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(names)))

	for _, name := range names[min(len(names), KeepFiles):] {
		if err := os.Remove(filepath.Join(dir, name)); err != nil {
			return err
		}
	}
	return nil
}

// RunIfDirty faz um backup se houve alterações desde o último e a pasta está
// configurada; caso contrário, não faz nada.
func (s *Service) RunIfDirty(ctx context.Context) error {
	if !s.dirty.Load() {
		return nil
	}

	dir, _, err := s.settings.Get(ctx, "backup.dir")
	if err != nil {
		return err
	}
	if dir == "" {
		return nil
	}

	_, err = s.RunNow(ctx)
	return err
}

// StartScheduler dispara RunIfDirty a cada Interval, até que ctx seja cancelado.
func (s *Service) StartScheduler(ctx context.Context) {
	go func() {
		ticker := time.NewTicker(Interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if err := s.RunIfDirty(ctx); err != nil {
					slog.Error("backup automático falhou", "error", err)
				}
			}
		}
	}()
}

func (s *Service) List(ctx context.Context) ([]FileInfo, error) {
	dir, _, err := s.settings.Get(ctx, "backup.dir")
	if err != nil {
		return nil, err
	}
	if dir == "" {
		return []FileInfo{}, nil
	}

	entries, err := os.ReadDir(dir)
	if err != nil {
		return []FileInfo{}, nil
	}

	files := []FileInfo{}
	for _, e := range entries {
		if e.IsDir() || !namePattern.MatchString(e.Name()) {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		files = append(files, FileInfo{
			Name:      e.Name(),
			SizeBytes: info.Size(),
			CreatedAt: createdAtFromName(e.Name()),
		})
	}
	sort.Slice(files, func(i, j int) bool { return files[i].Name > files[j].Name })

	return files, nil
}

func createdAtFromName(name string) string {
	trimmed := strings.TrimSuffix(strings.TrimPrefix(name, "data-"), ".db")
	t, err := time.ParseInLocation("2006-01-02_150405", trimmed, time.Local)
	if err != nil {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

// PrepareRestore valida o backup escolhido, salva um backup de segurança do
// estado atual e deixa o arquivo pronto para ser aplicado no próximo início
// (ApplyPendingRestore), já que o banco em uso não pode ser trocado em tempo real.
func (s *Service) PrepareRestore(ctx context.Context, name string) error {
	if !namePattern.MatchString(name) {
		return apperr.BadRequest("Nome de arquivo inválido")
	}

	dir, _, err := s.settings.Get(ctx, "backup.dir")
	if err != nil {
		return err
	}
	if dir == "" {
		return apperr.BadRequest("Pasta de backup não configurada")
	}

	path := filepath.Join(dir, name)
	if err := validateBackupFile(path); err != nil {
		return apperr.BadRequest("Arquivo de backup inválido")
	}

	preRestoreName := "pre-restore-" + s.now().Local().Format("2006-01-02_150405") + ".db"
	prePath := filepath.Join(s.dataDir, preRestoreName)
	if _, err := s.db.ExecContext(ctx, "VACUUM INTO ?", prePath); err != nil {
		return err
	}

	pendingPath := filepath.Join(s.dataDir, "restore-pending.db")
	if err := copyFile(path, pendingPath); err != nil {
		return err
	}

	return nil
}

func validateBackupFile(path string) error {
	roDB, err := sql.Open("sqlite", path+"?mode=ro")
	if err != nil {
		return err
	}
	defer roDB.Close()

	var integrity string
	if err := roDB.QueryRow("PRAGMA integrity_check").Scan(&integrity); err != nil || integrity != "ok" {
		return fmt.Errorf("integrity check falhou")
	}

	var tableName string
	if err := roDB.QueryRow("SELECT name FROM sqlite_master WHERE type='table' AND name='goose_db_version'").Scan(&tableName); err != nil {
		return err
	}

	return nil
}

// ApplyPendingRestore troca data.db pelo backup preparado por PrepareRestore,
// se houver algum. Deve ser chamada no início do programa, antes de db.Open.
func ApplyPendingRestore(dataDir string) (applied bool, err error) {
	pendingPath := filepath.Join(dataDir, "restore-pending.db")
	if _, err := os.Stat(pendingPath); err != nil {
		return false, nil
	}

	dbPath := appdir.DBPath(dataDir)
	for _, suffix := range []string{"", "-wal", "-shm"} {
		if err := os.Remove(dbPath + suffix); err != nil && !errors.Is(err, os.ErrNotExist) {
			return false, err
		}
	}

	if err := os.Rename(pendingPath, dbPath); err != nil {
		return false, err
	}

	return true, nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}
