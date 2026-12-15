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
	"flag"
	"log"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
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

// instance é a API e o banco de um inquilino.
type instance struct {
	sqlDB   *sql.DB
	handler http.Handler
}

type testServer struct {
	mu        sync.Mutex
	instances map[string]*instance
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

func dataDirOf(tenant string) string { return filepath.Join(baseDir, "t"+tenant) }

// build cria (ou recria) o banco e a API de um inquilino. Quem chama segura o
// mutex.
func (ts *testServer) build(tenant string) (*instance, error) {
	dataDir := dataDirOf(tenant)
	if err := removeAllRetry(dataDir); err != nil {
		return nil, err
	}
	backupsDir := filepath.Join(dataDir, "backups")
	if err := os.MkdirAll(backupsDir, 0o755); err != nil {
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

	inst := &instance{sqlDB: sqlDB, handler: srv.Handler}
	ts.instances[tenant] = inst
	return inst, nil
}

// instanceFor devolve a API do inquilino, criando na primeira vez que ele
// aparece.
func (ts *testServer) instanceFor(tenant string) (*instance, error) {
	ts.mu.Lock()
	defer ts.mu.Unlock()
	if inst, ok := ts.instances[tenant]; ok {
		return inst, nil
	}
	slog.Info("testserver.inquilino_novo", "tenant", tenant, "dataDir", dataDirOf(tenant))
	return ts.build(tenant)
}

func (ts *testServer) reset(w http.ResponseWriter, r *http.Request) {
	tenant := tenantOf(r)

	ts.mu.Lock()
	defer ts.mu.Unlock()
	if inst, ok := ts.instances[tenant]; ok {
		inst.sqlDB.Close()
		delete(ts.instances, tenant)
	}
	if _, err := ts.build(tenant); err != nil {
		slog.Error("falha ao resetar o banco de teste", "tenant", tenant, "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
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

	inst, err := ts.instanceFor(tenantOf(r))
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

	ts := &testServer{instances: map[string]*instance{}}
	// O inquilino 0 nasce pronto: é ele que responde o /api/health que o
	// Playwright espera antes de começar.
	if _, err := ts.instanceFor("0"); err != nil {
		log.Fatal(err)
	}

	slog.Info("testserver ouvindo", "addr", *addr, "baseDir", baseDir)
	if err := http.ListenAndServe(*addr, ts); err != nil {
		log.Fatal(err)
	}
}
