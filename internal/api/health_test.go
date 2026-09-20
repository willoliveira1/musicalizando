package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"agrega-musicas/internal/version"
)

const testDataDir = `C:\dados-de-teste`

func TestHandleHealth(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()

	NewRouter(&fakeObserver{}, testDataDir).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusOK)
	}

	var got healthResponse
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.Status != "ok" {
		t.Errorf("status = %q, want %q", got.Status, "ok")
	}
	if got.Version != version.Version {
		t.Errorf("version = %q, want %q", got.Version, version.Version)
	}
}

func TestHealthIncludesDataDir(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()
	NewRouter(&fakeObserver{}, testDataDir).ServeHTTP(rec, req)

	var body struct {
		Version string `json:"version"`
		DataDir string `json:"dataDir"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	if body.DataDir != testDataDir {
		t.Errorf("dataDir = %q, want %q", body.DataDir, testDataDir)
	}
	if body.Version == "" {
		t.Error("version não deveria vir vazia")
	}
}
