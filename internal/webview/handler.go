package webview

import (
	"log/slog"
	"net/http"

	"agrega-musicas/internal/api"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/webview", h.get)
}

// get nunca dá erro: sem canal, a tela segue sem o remendo de cookies e sem o
// tema escuro nos sites.
func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	page := h.svc.WSURL(r.Context())
	browser := h.svc.BrowserWSURL(r.Context())
	slog.Info("webview.devtools", "page", page != "", "browser", browser != "")
	api.WriteJSON(w, http.StatusOK, map[string]string{"wsUrl": page, "browserWsUrl": browser})
}
