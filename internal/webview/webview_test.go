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

// fakeDevToolsFull responde /json/list e /json/version, como o WebView2.
func fakeDevToolsFull(t *testing.T, list, version string) *Service {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/json/list":
			_, _ = w.Write([]byte(list))
		case "/json/version":
			_, _ = w.Write([]byte(version))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(server.Close)

	svc := NewService(1)
	svc.baseURL = server.URL
	return svc
}

// O canal do próprio navegador é o que alcança as janelas coladas (Etapa 16).
func TestBrowserWSURL(t *testing.T) {
	svc := fakeDevToolsFull(t, `[]`, `{"Browser":"Edge","webSocketDebuggerUrl":"ws://browser"}`)
	if got := svc.BrowserWSURL(context.Background()); got != "ws://browser" {
		t.Errorf("browserWsUrl = %q, want ws://browser", got)
	}

	if got := NewService(0).BrowserWSURL(context.Background()); got != "" {
		t.Errorf("sem porta o browserWsUrl deveria ser vazio, veio %q", got)
	}
	if got := fakeDevToolsFull(t, `[]`, `nao é json`).BrowserWSURL(context.Background()); got != "" {
		t.Errorf("resposta inválida deveria dar vazio, veio %q", got)
	}

	fora := NewService(1)
	fora.baseURL = "http://127.0.0.1:1" // ninguém escutando
	if got := fora.BrowserWSURL(context.Background()); got != "" {
		t.Errorf("DevTools fora do ar deveria dar vazio, veio %q", got)
	}
}

func TestHandlerEntregaOsDoisCanais(t *testing.T) {
	mux := http.NewServeMux()
	svc := fakeDevToolsFull(t,
		`[{"type":"page","url":"http://wails.localhost/","webSocketDebuggerUrl":"ws://app"}]`,
		`{"webSocketDebuggerUrl":"ws://browser"}`)
	NewHandler(svc).Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/webview", nil))
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["wsUrl"] != "ws://app" || body["browserWsUrl"] != "ws://browser" {
		t.Errorf("corpo = %s", rec.Body.String())
	}
}
