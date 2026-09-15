package backup

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"agrega-musicas/internal/appdir"
	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/db"
	"agrega-musicas/internal/settings"

	_ "modernc.org/sqlite"
)

var fixedNow = time.Date(2026, 9, 14, 21, 30, 0, 0, time.Local)

func newTestService(t *testing.T, dataDir string) (*Service, *sql.DB) {
	t.Helper()

	sqlDB, err := db.Open(filepath.Join(dataDir, "data.db"))
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })

	st := settings.NewStore(sqlDB)
	svc := NewService(sqlDB, st, dataDir)
	svc.now = func() time.Time { return fixedNow }
	return svc, sqlDB
}

func wantAppErrKind(t *testing.T, err error, kind apperr.Kind) {
	t.Helper()
	var appErr *apperr.Error
	if !errors.As(err, &appErr) {
		t.Fatalf("err = %v, want *apperr.Error", err)
	}
	if appErr.Kind != kind {
		t.Fatalf("kind = %q, want %q", appErr.Kind, kind)
	}
}

func TestRunNowWithoutDir(t *testing.T) {
	svc, _ := newTestService(t, t.TempDir())

	_, err := svc.RunNow(context.Background())
	wantAppErrKind(t, err, apperr.KindBadRequest)
}

func TestRunNowCreatesBackup(t *testing.T) {
	dataDir := t.TempDir()
	backupDir := t.TempDir()
	svc, _ := newTestService(t, dataDir)
	ctx := context.Background()

	if err := svc.SetDir(ctx, backupDir); err != nil {
		t.Fatalf("SetDir: %v", err)
	}

	status, err := svc.RunNow(ctx)
	if err != nil {
		t.Fatalf("RunNow: %v", err)
	}

	wantName := "data-2026-09-14_213000.db"
	if status.LastFile != wantName {
		t.Fatalf("LastFile = %q, want %q", status.LastFile, wantName)
	}

	backupPath := filepath.Join(backupDir, wantName)
	backupDB, err := sql.Open("sqlite", backupPath+"?mode=ro")
	if err != nil {
		t.Fatalf("open backup: %v", err)
	}
	defer backupDB.Close()

	var tableName string
	if err := backupDB.QueryRow("SELECT name FROM sqlite_master WHERE type='table' AND name='settings'").Scan(&tableName); err != nil {
		t.Fatalf("tabela settings ausente no backup: %v", err)
	}

	if _, err := os.Stat(backupPath + ".part"); !os.IsNotExist(err) {
		t.Fatalf("arquivo .part não deveria existir")
	}
	tmpEntries, err := os.ReadDir(filepath.Join(dataDir, "tmp"))
	if err != nil {
		t.Fatalf("ReadDir tmp: %v", err)
	}
	if len(tmpEntries) != 0 {
		t.Fatalf("pasta tmp deveria estar vazia, tem %v", tmpEntries)
	}
}

func TestRunNowKeepsOnly10(t *testing.T) {
	dataDir := t.TempDir()
	backupDir := t.TempDir()
	svc, _ := newTestService(t, dataDir)
	ctx := context.Background()

	if err := svc.SetDir(ctx, backupDir); err != nil {
		t.Fatalf("SetDir: %v", err)
	}

	for i := 1; i <= 12; i++ {
		name := fmt.Sprintf("data-2020-01-%02d_000000.db", i)
		if err := os.WriteFile(filepath.Join(backupDir, name), []byte("x"), 0o644); err != nil {
			t.Fatalf("write old file: %v", err)
		}
	}

	if _, err := svc.RunNow(ctx); err != nil {
		t.Fatalf("RunNow: %v", err)
	}

	entries, err := os.ReadDir(backupDir)
	if err != nil {
		t.Fatalf("ReadDir: %v", err)
	}
	if len(entries) != KeepFiles {
		t.Fatalf("entries = %d, want %d", len(entries), KeepFiles)
	}

	for _, name := range []string{"data-2020-01-01_000000.db", "data-2020-01-02_000000.db"} {
		if _, err := os.Stat(filepath.Join(backupDir, name)); !os.IsNotExist(err) {
			t.Errorf("%s deveria ter sido apagado", name)
		}
	}
}

func TestRunIfDirty(t *testing.T) {
	dataDir := t.TempDir()
	backupDir := t.TempDir()
	svc, _ := newTestService(t, dataDir)
	ctx := context.Background()

	if err := svc.SetDir(ctx, backupDir); err != nil {
		t.Fatalf("SetDir: %v", err)
	}
	svc.dirty.Store(false) // SetDir já marca dirty; zera para simular estado limpo

	if err := svc.RunIfDirty(ctx); err != nil {
		t.Fatalf("RunIfDirty: %v", err)
	}
	entries, _ := os.ReadDir(backupDir)
	if len(entries) != 0 {
		t.Fatalf("não deveria ter criado arquivo, entries=%v", entries)
	}

	svc.MarkDirty()
	if err := svc.RunIfDirty(ctx); err != nil {
		t.Fatalf("RunIfDirty após MarkDirty: %v", err)
	}
	entries, _ = os.ReadDir(backupDir)
	if len(entries) != 1 {
		t.Fatalf("deveria ter criado 1 arquivo, entries=%v", entries)
	}
}

func TestSetDirNonexistent(t *testing.T) {
	dataDir := t.TempDir()
	svc, _ := newTestService(t, dataDir)

	err := svc.SetDir(context.Background(), filepath.Join(dataDir, "nao-existe"))
	wantAppErrKind(t, err, apperr.KindValidation)
}

func TestPrepareRestoreInvalidName(t *testing.T) {
	dataDir := t.TempDir()
	backupDir := t.TempDir()
	svc, _ := newTestService(t, dataDir)
	ctx := context.Background()

	if err := svc.SetDir(ctx, backupDir); err != nil {
		t.Fatalf("SetDir: %v", err)
	}

	err := svc.PrepareRestore(ctx, `..\x.db`)
	wantAppErrKind(t, err, apperr.KindBadRequest)
}

func TestPrepareRestoreNotSQLite(t *testing.T) {
	dataDir := t.TempDir()
	backupDir := t.TempDir()
	svc, _ := newTestService(t, dataDir)
	ctx := context.Background()

	if err := svc.SetDir(ctx, backupDir); err != nil {
		t.Fatalf("SetDir: %v", err)
	}

	name := "data-2020-01-01_000000.db"
	if err := os.WriteFile(filepath.Join(backupDir, name), []byte("não é um banco sqlite"), 0o644); err != nil {
		t.Fatalf("write fake file: %v", err)
	}

	err := svc.PrepareRestore(ctx, name)
	wantAppErrKind(t, err, apperr.KindBadRequest)
}

func TestPrepareRestoreAndApply(t *testing.T) {
	dataDir := t.TempDir()
	backupDir := t.TempDir()
	svc, sqlDB := newTestService(t, dataDir)
	ctx := context.Background()

	if err := svc.SetDir(ctx, backupDir); err != nil {
		t.Fatalf("SetDir: %v", err)
	}
	if err := svc.settings.Set(ctx, "marker", "original"); err != nil {
		t.Fatalf("Set marker: %v", err)
	}

	if _, err := svc.RunNow(ctx); err != nil {
		t.Fatalf("RunNow: %v", err)
	}
	status, err := svc.Status(ctx)
	if err != nil {
		t.Fatalf("Status: %v", err)
	}
	backupName := status.LastFile

	// muda o valor depois do backup, para provar que a restauração volta o valor antigo
	if err := svc.settings.Set(ctx, "marker", "changed"); err != nil {
		t.Fatalf("Set marker changed: %v", err)
	}

	if err := svc.PrepareRestore(ctx, backupName); err != nil {
		t.Fatalf("PrepareRestore: %v", err)
	}

	sqlDB.Close()

	applied, err := ApplyPendingRestore(dataDir)
	if err != nil {
		t.Fatalf("ApplyPendingRestore: %v", err)
	}
	if !applied {
		t.Fatalf("applied = false, want true")
	}

	restoredDB, err := db.Open(appdir.DBPath(dataDir))
	if err != nil {
		t.Fatalf("reopen db: %v", err)
	}
	defer restoredDB.Close()

	var value string
	if err := restoredDB.QueryRow("SELECT value FROM settings WHERE key = 'marker'").Scan(&value); err != nil {
		t.Fatalf("query marker: %v", err)
	}
	if value != "original" {
		t.Fatalf("marker = %q, want %q", value, "original")
	}
}
