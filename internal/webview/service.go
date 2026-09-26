// Package webview descobre o canal DevTools da própria janela do app. A tela
// usa esse canal para instalar o remendo de cookies dos sites embutidos
// (Etapa 15): sem ele, o site não consegue gravar cookie nenhum.
package webview

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"time"
)

// AppOrigin é a origem de onde o Wails serve a tela no Windows.
const AppOrigin = "http://wails.localhost"

const requestTimeout = 3 * time.Second

type target struct {
	Type                 string `json:"type"`
	URL                  string `json:"url"`
	WebSocketDebuggerURL string `json:"webSocketDebuggerUrl"`
}

type Service struct {
	baseURL string // vazio = sem depuração (testes de interface, navegador comum)
	client  *http.Client
}

// NewService recebe a porta de depuração; 0 desliga o recurso.
func NewService(port int) *Service {
	base := ""
	if port > 0 {
		base = fmt.Sprintf("http://127.0.0.1:%d", port)
	}
	return &Service{baseURL: base, client: &http.Client{Timeout: requestTimeout}}
}

// WSURL devolve o endereço do canal da tela do app, ou "" quando não há
// depuração ligada (ou o alvo ainda não existe).
func (s *Service) WSURL(ctx context.Context) string {
	if s.baseURL == "" {
		return ""
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.baseURL+"/json/list", nil)
	if err != nil {
		return ""
	}
	res, err := s.client.Do(req)
	if err != nil {
		slog.Warn("não foi possível falar com o DevTools", "error", err)
		return ""
	}
	defer res.Body.Close()

	var targets []target
	if err := json.NewDecoder(res.Body).Decode(&targets); err != nil {
		slog.Warn("resposta inesperada do DevTools", "error", err)
		return ""
	}

	for _, t := range targets {
		if t.Type == "page" && strings.HasPrefix(t.URL, AppOrigin) {
			return t.WebSocketDebuggerURL
		}
	}
	return ""
}

// BrowserWSURL devolve o canal do próprio navegador (/devtools/browser/...).
// É por ele que a tela alcança os outros alvos — as janelas coladas dos sites
// que proíbem ser embutidos (Etapa 16). Vazio = sem depuração ligada.
func (s *Service) BrowserWSURL(ctx context.Context) string {
	if s.baseURL == "" {
		return ""
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.baseURL+"/json/version", nil)
	if err != nil {
		return ""
	}
	res, err := s.client.Do(req)
	if err != nil {
		slog.Warn("não foi possível falar com o DevTools", "error", err)
		return ""
	}
	defer res.Body.Close()

	var version struct {
		WebSocketDebuggerURL string `json:"webSocketDebuggerUrl"`
	}
	if err := json.NewDecoder(res.Body).Decode(&version); err != nil {
		slog.Warn("resposta inesperada do DevTools", "error", err)
		return ""
	}
	return version.WebSocketDebuggerURL
}

// FreePort pede ao sistema uma porta livre em 127.0.0.1.
func FreePort() (int, error) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer listener.Close()
	return listener.Addr().(*net.TCPAddr).Port, nil
}
