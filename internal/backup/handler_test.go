package backup

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"agrega-musicas/internal/db"
	"agrega-musicas/internal/desktop"
	"agrega-musicas/internal/settings"
)

func newTestHandler(t *testing.T, chosenDir string) *Handler {
	t.Helper()

	dataDir := t.TempDir()
	sqlDB, err := db.Open(filepath.Join(dataDir, "data.db"))
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })

	svc := NewService(sqlDB, settings.NewStore(sqlDB), dataDir)
	return NewHandler(svc, &desktop.Fake{ChosenDir: chosenDir})
}

func TestChooseDirCancel(t *testing.T) {
	h := newTestHandler(t, "")
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/backup/choose-dir", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	var status Status
	if err := json.NewDecoder(rec.Body).Decode(&status); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if status.Dir != "" {
		t.Fatalf("Dir = %q, want vazio (cancelado)", status.Dir)
	}
}

func TestChooseDirSelected(t *testing.T) {
	backupDir := t.TempDir()
	h := newTestHandler(t, backupDir)
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/backup/choose-dir", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	var status Status
	if err := json.NewDecoder(rec.Body).Decode(&status); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if status.Dir != backupDir {
		t.Fatalf("Dir = %q, want %q", status.Dir, backupDir)
	}
}
