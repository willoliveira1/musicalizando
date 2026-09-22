package webview

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

// fakeDevTools responde /json/list como o WebView2 responde.
func fakeDevTools(t *testing.T, body string) *Service {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/json/list" {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(server.Close)

	svc := NewService(1)
	svc.baseURL = server.URL
	return svc
}

func TestWSURLPicksTheAppPage(t *testing.T) {
	svc := fakeDevTools(t, `[
		{"type":"page","url":"https://www.cifraclub.com.br/","webSocketDebuggerUrl":"ws://site"},
		{"type":"iframe","url":"http://wails.localhost/","webSocketDebuggerUrl":"ws://iframe"},
		{"type":"page","url":"http://wails.localhost/#/acordes","webSocketDebuggerUrl":"ws://app"}
	]`)

	if got := svc.WSURL(context.Background()); got != "ws://app" {
		t.Errorf("wsUrl = %q, want ws://app", got)
	}
}

func TestWSURLWithoutPort(t *testing.T) {
	if got := NewService(0).WSURL(context.Background()); got != "" {
		t.Errorf("sem porta o wsUrl deveria ser vazio, veio %q", got)
	}
}

func TestWSURLWhenDevToolsIsUnreachableOrEmpty(t *testing.T) {
	if got := fakeDevTools(t, `[]`).WSURL(context.Background()); got != "" {
		t.Errorf("sem alvo do app o wsUrl deveria ser vazio, veio %q", got)
	}
	if got := fakeDevTools(t, `nao é json`).WSURL(context.Background()); got != "" {
		t.Errorf("resposta inválida deveria dar vazio, veio %q", got)
	}

	svc := NewService(1)
	svc.baseURL = "http://127.0.0.1:1" // ninguém escutando
	if got := svc.WSURL(context.Background()); got != "" {
		t.Errorf("DevTools fora do ar deveria dar vazio, veio %q", got)
	}
}

func TestHandler(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(fakeDevTools(t, `[{"type":"page","url":"http://wails.localhost/","webSocketDebuggerUrl":"ws://app"}]`)).Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/webview", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["wsUrl"] != "ws://app" {
		t.Errorf("corpo = %s", rec.Body.String())
	}
}

func TestFreePort(t *testing.T) {
	port, err := FreePort()
	if err != nil {
		t.Fatalf("FreePort: %v", err)
	}
	if port < 1024 || port > 65535 {
		t.Errorf("porta fora da faixa: %d", port)
	}
	// A porta serve para montar a URL do DevTools.
	if !strings.HasSuffix(NewService(port).baseURL, strconv.Itoa(port)) {
		t.Errorf("baseURL não usou a porta %d", port)
	}
}
