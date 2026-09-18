// Comando testserver sobe a API real com um banco SQLite numa pasta temporária,
// para os testes de interface (Playwright). Nunca entra no binário da aplicação.
package main

import (
	"database/sql"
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
	"agrega-musicas/internal/server"
)

var dataDir = filepath.Join(os.TempDir(), "agrega-e2e")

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

	srv, err := server.New(server.Deps{DB: sqlDB, DataDir: dataDir, Desktop: &desktop.Fake{ChosenDir: backupsDir}})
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

	ts.mu.RLock()
	handler := ts.handler
	ts.mu.RUnlock()
	handler.ServeHTTP(w, r)
}

func main() {
	addr := flag.String("addr", "127.0.0.1:4010", "endereço para escutar")
	flag.Parse()

	ts := &testServer{}
	if err := ts.build(); err != nil {
		log.Fatal(err)
	}

	slog.Info("testserver ouvindo", "addr", *addr, "dataDir", dataDir)
	if err := http.ListenAndServe(*addr, ts); err != nil {
		log.Fatal(err)
	}
}
