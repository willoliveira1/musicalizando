package desktop

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestOpenURL(t *testing.T) {
	fake := &Fake{}
	h := NewHandler(fake)
	mux := http.NewServeMux()
	h.Register(mux)

	body, _ := json.Marshal(map[string]string{"url": "https://example.com"})
	req := httptest.NewRequest(http.MethodPost, "/api/desktop/open-url", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusNoContent)
	}
	if len(fake.OpenedURLs) != 1 || fake.OpenedURLs[0] != "https://example.com" {
		t.Fatalf("OpenedURLs = %v", fake.OpenedURLs)
	}
}

func TestOpenURLRejectsInvalidScheme(t *testing.T) {
	fake := &Fake{}
	h := NewHandler(fake)
	mux := http.NewServeMux()
	h.Register(mux)

	for _, url := range []string{"file:///C:/", "javascript:alert(1)"} {
		body, _ := json.Marshal(map[string]string{"url": url})
		req := httptest.NewRequest(http.MethodPost, "/api/desktop/open-url", bytes.NewReader(body))
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusUnprocessableEntity {
			t.Errorf("url=%q status = %d, want %d", url, rec.Code, http.StatusUnprocessableEntity)
		}
	}
	if len(fake.OpenedURLs) != 0 {
		t.Fatalf("OpenedURLs = %v, want empty", fake.OpenedURLs)
	}
}

func TestRestart(t *testing.T) {
	fake := &Fake{}
	h := NewHandler(fake)
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/desktop/restart", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusAccepted {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusAccepted)
	}
}
