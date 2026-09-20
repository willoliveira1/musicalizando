package chords

import (
	"net/http"

	"agrega-musicas/internal/api"
	"agrega-musicas/internal/apperr"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/chords/meta", h.meta)
	mux.HandleFunc("GET /api/chords", h.list)
	mux.HandleFunc("GET /api/chords/{id}", h.get)
}

func (h *Handler) meta(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, h.svc.Meta())
}

// list: ?root=&suffix= devolve 0 ou 1 acorde com shapes; ?q= busca pelo nome
// (sem shapes).
func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	root, suffix := query.Get("root"), query.Get("suffix")

	switch {
	case root != "" && suffix != "":
		c, err := h.svc.Get(r.Context(), root, suffix)
		if err != nil {
			api.WriteError(w, r, err)
			return
		}
		items := []Chord{}
		if c != nil {
			items = append(items, *c)
		}
		api.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
	case query.Has("q"):
		items, err := h.svc.Search(r.Context(), query.Get("q"))
		if err != nil {
			api.WriteError(w, r, err)
			return
		}
		api.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
	default:
		api.WriteError(w, r, apperr.BadRequest("Informe root e suffix, ou q"))
	}
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	c, err := h.svc.ByID(r.Context(), id)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, c)
}
