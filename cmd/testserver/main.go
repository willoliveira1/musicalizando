// Comando testserver sobe a API real com um banco SQLite numa pasta temporária,
// para os testes de interface (Playwright). Nunca entra no binário da aplicação.
//
// Ele atende vários "inquilinos" ao mesmo tempo (Etapa 28): cada worker do
// Playwright manda o cabeçalho X-Test-Tenant com o número dele e recebe um
// banco só seu. Era isso ou subir um servidor por worker — e aí cada arquivo
// de teste teria de descobrir em que porta falar. Assim o endereço continua
// um só e nenhum teste precisou mudar.
package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"flag"
	"log"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"time"

	"musicalizando/internal/appdir"
	"musicalizando/internal/db"
	"musicalizando/internal/desktop"
	"musicalizando/internal/logging"
	"musicalizando/internal/server"
)

var (
	baseDir = filepath.Join(os.TempDir(), "musicalizando-e2e")
	// Fora de baseDir, que é apagada a cada teste: o fixture dos testes de
	// interface lê o trecho do log de cada teste e anexa quando ele falha.
	logsDir = filepath.Join(os.TempDir(), "musicalizando-e2e-logs")
)

// TenantHeader é como o worker do Playwright diz qual banco é o dele.
const TenantHeader = "X-Test-Tenant"

// EpochHeader diz de qual reset (de qual teste) a requisição é. Um teste que
// acabou ainda pode ter um salvamento atrasado a caminho (o estado das abas é
// gravado 300 ms depois da mudança); sem isso, ele chegava depois do reset do
// teste seguinte e punha abas do anterior no banco dele (Etapa 32).
const EpochHeader = "X-Test-Epoch"

// instance é a API e o banco de um inquilino.
type instance struct {
	sqlDB   *sql.DB
	handler http.Handler
}

// slot guarda o inquilino com um cadeado só dele (Etapa 32): o reset de um
// worker não segura as requisições dos outros.
type slot struct {
	mu    sync.Mutex
	inst  *instance
	epoch int // sobe a cada reset
}

type testServer struct {
	base     string // pasta dos inquilinos (apagada ao subir)
	template string // banco-modelo, já migrado e com o dicionário de acordes

	mu    sync.Mutex // só para o mapa
	slots map[string]*slot
}

func newTestServer(base string) (*testServer, error) {
	ts := &testServer{base: base, slots: map[string]*slot{}}
	tpl, err := makeTemplate(filepath.Join(base, "template"))
	if err != nil {
		return nil, err
	}
	ts.template = tpl
	return ts, nil
}

// makeTemplate monta, uma vez, o banco que cada reset copia: migrations e as
// 4.183 formas de acorde do dicionário. Montar isso a cada teste custava
// 0,35 s, e com um cadeado global os workers esperavam uns pelos outros.
func makeTemplate(dir string) (string, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	path := appdir.DBPath(dir)
	sqlDB, err := db.Open(path)
	if err != nil {
		return "", err
	}
	if _, err := server.New(server.Deps{DB: sqlDB, DataDir: dir, Desktop: &desktop.Fake{}}); err != nil {
		sqlDB.Close()
		return "", err
	}
	// Tudo para dentro do data.db: a cópia leva um arquivo só.
	if _, err := sqlDB.Exec("PRAGMA wal_checkpoint(TRUNCATE)"); err != nil {
		sqlDB.Close()
		return "", err
	}
	if err := sqlDB.Close(); err != nil {
		return "", err
	}
	return path, nil
}

func copyFile(from, to string) error {
	data, err := os.ReadFile(from)
	if err != nil {
		return err
	}
	return os.WriteFile(to, data, 0o644)
}

// removeAllRetry apaga a pasta tentando de novo por até 3 s: logo depois de
// fechar o banco, o Windows (antivírus, indexador) às vezes ainda segura o
// data.db por um instante ("arquivo já está sendo usado por outro processo").
func removeAllRetry(dir string) error {
	deadline := time.Now().Add(3 * time.Second)
	for {
		err := os.RemoveAll(dir)
		if err == nil || time.Now().After(deadline) {
			return err
		}
		time.Sleep(50 * time.Millisecond)
	}
}

// tenantOf lê o inquilino do cabeçalho. Só dígitos passam, e no máximo dois:
// o valor vira nome de pasta, e daí não pode ser um caminho.
func tenantOf(r *http.Request) string {
	raw := r.Header.Get(TenantHeader)
	if raw == "" || len(raw) > 2 {
		return "0"
	}
	for _, c := range raw {
		if c < '0' || c > '9' {
			return "0"
		}
	}
	return raw
}

func (ts *testServer) dataDirOf(tenant string) string { return filepath.Join(ts.base, "t"+tenant) }

func (ts *testServer) slotOf(tenant string) *slot {
	ts.mu.Lock()
	defer ts.mu.Unlock()
	s, ok := ts.slots[tenant]
	if !ok {
		s = &slot{}
		ts.slots[tenant] = s
	}
	return s
}

// build cria (ou recria) o banco e a API de um inquilino a partir de uma
// cópia do banco-modelo. Quem chama segura o cadeado do inquilino.
func (ts *testServer) build(tenant string) (*instance, error) {
	dataDir := ts.dataDirOf(tenant)
	if err := removeAllRetry(dataDir); err != nil {
		return nil, err
	}
	backupsDir := filepath.Join(dataDir, "backups")
	if err := os.MkdirAll(backupsDir, 0o755); err != nil {
		return nil, err
	}
	if err := copyFile(ts.template, appdir.DBPath(dataDir)); err != nil {
		return nil, err
	}

	sqlDB, err := db.Open(appdir.DBPath(dataDir))
	if err != nil {
		return nil, err
	}

	srv, err := server.New(server.Deps{
		DB:      sqlDB,
		DataDir: dataDir,
		Desktop: &desktop.Fake{ChosenDir: backupsDir, SavePath: filepath.Join(dataDir, "export.txt")},
	})
	if err != nil {
		sqlDB.Close()
		return nil, err
	}

	return &instance{sqlDB: sqlDB, handler: srv.Handler}, nil
}

// errStaleEpoch: a requisição é de um teste que já acabou.
var errStaleEpoch = errors.New("requisição de um teste anterior")

// instanceFor devolve a API do inquilino, criando na primeira vez que ele
// aparece. epoch vazio (o /api/health que o Playwright espera, por exemplo)
// passa sempre; com valor, tem de ser o do último reset.
func (ts *testServer) instanceFor(tenant, epoch string) (*instance, error) {
	s := ts.slotOf(tenant)
	s.mu.Lock()
	defer s.mu.Unlock()
	if epoch != "" && epoch != strconv.Itoa(s.epoch) {
		return nil, errStaleEpoch
	}
	if s.inst == nil {
		slog.Info("testserver.inquilino_novo", "tenant", tenant, "dataDir", ts.dataDirOf(tenant))
		inst, err := ts.build(tenant)
		if err != nil {
			return nil, err
		}
		s.inst = inst
	}
	return s.inst, nil
}

// resetTenant fecha o banco do inquilino, põe uma cópia nova do modelo e
// devolve a época nova.
func (ts *testServer) resetTenant(tenant string) (int, error) {
	s := ts.slotOf(tenant)
	s.mu.Lock()
	defer s.mu.Unlock()
	s.epoch++
	if s.inst != nil {
		s.inst.sqlDB.Close()
		s.inst = nil
	}
	inst, err := ts.build(tenant)
	if err != nil {
		return 0, err
	}
	s.inst = inst
	return s.epoch, nil
}

func (ts *testServer) reset(w http.ResponseWriter, r *http.Request) {
	tenant := tenantOf(r)
	epoch, err := ts.resetTenant(tenant)
	if err != nil {
		slog.Error("falha ao resetar o banco de teste", "tenant", tenant, "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]int{"epoch": epoch})
}

func (ts *testServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodPost && r.URL.Path == "/__test/reset" {
		ts.reset(w, r)
		return
	}
	if r.Method == http.MethodGet && r.URL.Path == "/__test/log-offset" {
		logOffset(w)
		return
	}

	inst, err := ts.instanceFor(tenantOf(r), r.Header.Get(EpochHeader))
	if errors.Is(err, errStaleEpoch) {
		// Recusada sem tocar no banco do teste que está rodando agora.
		slog.Info("testserver.requisicao_de_teste_anterior", "method", r.Method, "path", r.URL.Path)
		w.WriteHeader(http.StatusGone)
		return
	}
	if err != nil {
		slog.Error("falha ao montar o banco de teste", "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	inst.handler.ServeHTTP(w, r)
}

// logOffset responde o arquivo de log do dia e o tamanho atual dele: o
// fixture guarda isso antes de cada teste e lê dali em diante.
//
// O log é um só para todos os inquilinos (o slog é global), então com vários
// workers o trecho anexado a um teste que falha pode trazer linhas dos
// outros. Para depurar um caso, rode aquele arquivo com --workers=1.
func logOffset(w http.ResponseWriter) {
	file := filepath.Join(logsDir, logging.FileName(time.Now()))
	var offset int64
	if info, err := os.Stat(file); err == nil {
		offset = info.Size()
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"file": file, "offset": offset})
}

func main() {
	addr := flag.String("addr", "127.0.0.1:4010", "endereço para escutar")
	flag.Parse()

	if err := os.MkdirAll(logsDir, 0o755); err != nil {
		log.Fatal(err)
	}
	_, logCloser, err := logging.Setup(logsDir, true)
	if err != nil {
		log.Fatal(err)
	}
	defer logCloser.Close()

	// Começa do zero: sobra de execução anterior não entra em teste nenhum.
	if err := removeAllRetry(baseDir); err != nil {
		log.Fatal(err)
	}

	ts, err := newTestServer(baseDir)
	if err != nil {
		log.Fatal(err)
	}
	// O inquilino 0 nasce pronto: é ele que responde o /api/health que o
	// Playwright espera antes de começar.
	if _, err := ts.instanceFor("0", ""); err != nil {
		log.Fatal(err)
	}

	slog.Info("testserver ouvindo", "addr", *addr, "baseDir", baseDir)
	if err := http.ListenAndServe(*addr, ts); err != nil {
		log.Fatal(err)
	}
}

// closeAll fecha os bancos de todos os inquilinos (testes do próprio
// testserver: o Windows não apaga um data.db aberto).
func (ts *testServer) closeAll() {
	ts.mu.Lock()
	defer ts.mu.Unlock()
	for _, s := range ts.slots {
		s.mu.Lock()
		if s.inst != nil {
			s.inst.sqlDB.Close()
			s.inst = nil
		}
		s.mu.Unlock()
	}
}
