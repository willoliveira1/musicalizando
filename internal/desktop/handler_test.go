package desktop

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const testDataDir = `C:\dados-de-teste`

func TestOpenURL(t *testing.T) {
	fake := &Fake{}
	h := NewHandler(fake, testDataDir)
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
	h := NewHandler(fake, testDataDir)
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
	h := NewHandler(fake, testDataDir)
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/desktop/restart", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusAccepted {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusAccepted)
	}
}

func TestSaveText(t *testing.T) {
	fake := &Fake{SavePath: `C:\tmp\export.txt`}
	mux := http.NewServeMux()
	NewHandler(fake, testDataDir).Register(mux)

	body := strings.NewReader(`{"suggestedName":"minha-tab.txt","content":"linha 1\nlinha 2"}`)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/desktop/save-text", body))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, corpo %s", rec.Code, rec.Body.String())
	}
	var out struct {
		Path string `json:"path"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.Path != fake.SavePath {
		t.Errorf("path = %q, want %q", out.Path, fake.SavePath)
	}
	if len(fake.SavedTexts) != 1 || fake.SavedTexts[0].Name != "minha-tab.txt" ||
		fake.SavedTexts[0].Content != "linha 1\nlinha 2" {
		t.Errorf("salvou %+v", fake.SavedTexts)
	}
}

func TestSaveTextCancelled(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(&Fake{SavePath: ""}, testDataDir).Register(mux)

	rec := httptest.NewRecorder()
	body := strings.NewReader(`{"suggestedName":"x.txt","content":"a"}`)
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/desktop/save-text", body))

	if rec.Code != http.StatusOK || rec.Body.String() != "{\"path\":\"\"}\n" {
		t.Fatalf("status %d, corpo %s", rec.Code, rec.Body.String())
	}
}

func TestSaveTextWithoutName(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(&Fake{}, testDataDir).Register(mux)

	rec := httptest.NewRecorder()
	body := strings.NewReader(`{"suggestedName":"  ","content":"a"}`)
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/desktop/save-text", body))

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422", rec.Code)
	}
}

func TestWindowsText(t *testing.T) {
	cases := []struct{ in, want string }{
		{"a\nb\r\nc", "a\r\nb\r\nc"},
		{"", ""},
		{"sem quebra", "sem quebra"},
		{"fim\n", "fim\r\n"},
	}
	for _, c := range cases {
		if got := WindowsText(c.in); got != c.want {
			t.Errorf("WindowsText(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

func TestOpenDataDir(t *testing.T) {
	fake := &Fake{}
	mux := http.NewServeMux()
	NewHandler(fake, testDataDir).Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/desktop/open-data-dir", nil))

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if len(fake.OpenedPaths) != 1 || fake.OpenedPaths[0] != testDataDir {
		t.Errorf("abriu %v, want [%s]", fake.OpenedPaths, testDataDir)
	}
}
