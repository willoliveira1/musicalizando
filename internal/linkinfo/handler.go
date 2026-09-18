package linkinfo

import (
	"net/http"

	"agrega-musicas/internal/api"
	"agrega-musicas/internal/apperr"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/link-info", h.get)
	mux.HandleFunc("GET /api/link-info/embeddable", h.embeddable)
}

func (h *Handler) embeddable(w http.ResponseWriter, r *http.Request) {
	rawURL := r.URL.Query().Get("url")
	if rawURL == "" {
		api.WriteError(w, r, apperr.BadRequest("url é obrigatória"))
		return
	}

	result, err := h.svc.CheckEmbeddable(r.Context(), rawURL)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, result)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	rawURL := r.URL.Query().Get("url")
	if rawURL == "" {
		api.WriteError(w, r, apperr.BadRequest("url é obrigatória"))
		return
	}

	info, err := h.svc.FetchInfo(r.Context(), rawURL)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, info)
}
