package api

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"agrega-musicas/internal/apperr"
)

type fakeObserver struct{ marked bool }

func (f *fakeObserver) MarkDirty() { f.marked = true }

type markDirtyModule struct{}

func (markDirtyModule) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/mark-test", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, http.StatusOK, map[string]string{"ok": "true"})
	})
	mux.HandleFunc("POST /api/mark-test", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, http.StatusOK, map[string]string{"ok": "true"})
	})
	mux.HandleFunc("POST /api/mark-test/invalid", func(w http.ResponseWriter, r *http.Request) {
		WriteError(w, r, apperr.Validation(map[string]string{"campo": "obrigatório"}))
	})
	for _, pattern := range []string{"PUT /api/ui-state", "PUT /api/settings/tabs", "POST /api/logs"} {
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			WriteJSON(w, http.StatusOK, map[string]string{"ok": "true"})
		})
	}
}

func TestMarkDirtyOnWrite(t *testing.T) {
	tests := []struct {
		name   string
		method string
		path   string
		want   bool
	}{
		{"POST 200 marca", http.MethodPost, "/api/mark-test", true},
		{"GET não marca", http.MethodGet, "/api/mark-test", false},
		{"POST 422 não marca", http.MethodPost, "/api/mark-test/invalid", false},
		{"PUT do estado da interface não marca", http.MethodPut, "/api/ui-state", false},
		{"PUT dos limites de abas marca", http.MethodPut, "/api/settings/tabs", true},
		{"POST dos logs da tela não marca", http.MethodPost, "/api/logs", false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			observer := &fakeObserver{}
			handler := NewRouter(observer, testDataDir, markDirtyModule{})

			req := httptest.NewRequest(tt.method, tt.path, nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			if observer.marked != tt.want {
				t.Errorf("marked = %v, want %v", observer.marked, tt.want)
			}
		})
	}
}

func TestRequestLoggerSkipsClientLogs(t *testing.T) {
	var out bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&out, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	handler := NewRouter(&fakeObserver{}, testDataDir, markDirtyModule{})
	for _, path := range []string{"/api/logs", "/api/mark-test"} {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, path, nil))
	}

	for _, quieto := range []string{"path=/api/logs", "path=/api/site-windows"} {
		if strings.Contains(out.String(), quieto) {
			t.Errorf("%s não deveria gerar linha api:\n%s", quieto, out.String())
		}
	}
	if !strings.Contains(out.String(), "path=/api/mark-test") {
		t.Errorf("as outras rotas continuam registradas:\n%s", out.String())
	}
}
