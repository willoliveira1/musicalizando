package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"agrega-musicas/internal/db"
)

func TestServerHealthAndNotFound(t *testing.T) {
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	defer sqlDB.Close()

	srv, err := New(Deps{DB: sqlDB, DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("New: %v", err)
	}

	healthReq := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	healthRec := httptest.NewRecorder()
	srv.Handler.ServeHTTP(healthRec, healthReq)
	if healthRec.Code != http.StatusOK {
		t.Errorf("GET /api/health status = %d, want %d", healthRec.Code, http.StatusOK)
	}

	notFoundReq := httptest.NewRequest(http.MethodGet, "/api/nada", nil)
	notFoundRec := httptest.NewRecorder()
	srv.Handler.ServeHTTP(notFoundRec, notFoundReq)
	if notFoundRec.Code != http.StatusNotFound {
		t.Errorf("GET /api/nada status = %d, want %d", notFoundRec.Code, http.StatusNotFound)
	}
}
