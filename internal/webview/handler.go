package webview

import (
	"net/http"

	"agrega-musicas/internal/api"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/webview", h.get)
}

// get nunca dá erro: sem canal, a tela segue sem o remendo de cookies.
func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]string{"wsUrl": h.svc.WSURL(r.Context())})
}
