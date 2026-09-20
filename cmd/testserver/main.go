// Comando testserver sobe a API real com um banco SQLite numa pasta temporária,
// para os testes de interface (Playwright). Nunca entra no binário da aplicação.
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

	"agrega-musicas/internal/appdir"
	"agrega-musicas/internal/db"
	"agrega-musicas/internal/desktop"
	"agrega-musicas/internal/logging"
	"agrega-musicas/internal/server"
)

var (
	dataDir = filepath.Join(os.TempDir(), "agrega-e2e")
	// Fora de dataDir, que é apagada a cada teste: o fixture dos testes de
	// interface lê o trecho do log de cada teste e anexa quando ele falha.
	logsDir = filepath.Join(os.TempDir(), "agrega-e2e-logs")
)

type testServer struct {
	mu      sync.RWMutex
	sqlDB   *sql.DB
	handler http.Handler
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

func (ts *testServer) build() error {
	if err := removeAllRetry(dataDir); err != nil {
		return err
	}
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return err
	}

	backupsDir := filepath.Join(dataDir, "backups")
	if err := os.MkdirAll(backupsDir, 0o755); err != nil {
		return err
	}

	sqlDB, err := db.Open(appdir.DBPath(dataDir))
	if err != nil {
		return err
	}

	srv, err := server.New(server.Deps{DB: sqlDB, DataDir: dataDir, Desktop: &desktop.Fake{ChosenDir: backupsDir, SavePath: filepath.Join(dataDir, "export.txt")}})
	if err != nil {
		sqlDB.Close()
		return err
	}

	ts.sqlDB = sqlDB
	ts.handler = srv.Handler
	return nil
}

func (ts *testServer) reset(w http.ResponseWriter, r *http.Request) {
	ts.mu.Lock()
	defer ts.mu.Unlock()

	ts.sqlDB.Close()
	if err := ts.build(); err != nil {
		slog.Error("falha ao resetar o banco de teste", "error", err)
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

	ts.mu.RLock()
	handler := ts.handler
	ts.mu.RUnlock()
	handler.ServeHTTP(w, r)
}

// logOffset responde o arquivo de log do dia e o tamanho atual dele: o
// fixture guarda isso antes de cada teste e lê dali em diante.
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

	ts := &testServer{}
	if err := ts.build(); err != nil {
		log.Fatal(err)
	}

	slog.Info("testserver ouvindo", "addr", *addr, "dataDir", dataDir)
	if err := http.ListenAndServe(*addr, ts); err != nil {
		log.Fatal(err)
	}
}
