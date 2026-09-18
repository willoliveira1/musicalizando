package clientlog

import (
	"encoding/json"
	"net/http"

	"agrega-musicas/internal/api"
	"agrega-musicas/internal/apperr"
)

// maxBodyBytes limita o lote: a tela manda no máximo 50 entradas por vez, e
// as pilhas de erro são cortadas em 4.000 caracteres.
const maxBodyBytes = 256 << 10

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/logs", h.post)
}

func (h *Handler) post(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	var in Batch
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		api.WriteError(w, r, apperr.BadRequest("JSON inválido: "+err.Error()))
		return
	}
	if err := h.svc.Write(r.Context(), in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteNoContent(w)
}
