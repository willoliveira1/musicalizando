package changelog

import (
	"net/http"

	"agrega-musicas/internal/api"
)

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/changelog", h.list)
}

func (h *Handler) list(w http.ResponseWriter, _ *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": Releases()})
}
