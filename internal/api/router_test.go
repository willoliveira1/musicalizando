package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRouterUnknownRouteReturns404(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/nada", nil)
	rec := httptest.NewRecorder()

	NewRouter(&fakeObserver{}, testDataDir).ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusNotFound)
	}

	var got errorResponse
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.Error.Code != "not_found" {
		t.Errorf("code = %q, want %q", got.Error.Code, "not_found")
	}
}

type panicModule struct{}

func (panicModule) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/panic", func(w http.ResponseWriter, r *http.Request) {
		panic("boom")
	})
}

func TestRouterRecoversFromPanic(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/panic", nil)
	rec := httptest.NewRecorder()

	NewRouter(&fakeObserver{}, testDataDir, panicModule{}).ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusInternalServerError)
	}

	var got errorResponse
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.Error.Code != "internal" {
		t.Errorf("code = %q, want %q", got.Error.Code, "internal")
	}
}
