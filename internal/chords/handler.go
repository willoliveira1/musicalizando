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
	mux.HandleFunc("GET /api/chords/favorites", h.favorites)
	mux.HandleFunc("POST /api/chord-shapes", h.createShape)
	mux.HandleFunc("PUT /api/chord-shapes/{id}", h.updateShape)
	mux.HandleFunc("DELETE /api/chord-shapes/{id}", h.deleteShape)
	mux.HandleFunc("PATCH /api/chord-shapes/{id}/favorite", h.setFavorite)
	mux.HandleFunc("PATCH /api/chord-shapes/{id}/hidden", h.setHidden)
	mux.HandleFunc("POST /api/chords/{id}/restore", h.restore)
	mux.HandleFunc("GET /api/chords", h.list)
	mux.HandleFunc("GET /api/chords/{id}", h.get)
}

// instrumentOf lê ?instrument= (padrão violão) e recusa o que não conhece: o
// baixo, por exemplo, não tem dicionário de acordes (Etapa 22).
func instrumentOf(r *http.Request) (string, error) {
	instrument := r.URL.Query().Get("instrument")
	if instrument == "" {
		return InstrumentGuitar, nil
	}
	if !ValidInstrument(instrument) {
		return "", apperr.Validation(map[string]string{"instrument": "Use guitar ou ukulele"})
	}
	return instrument, nil
}

func (h *Handler) meta(w http.ResponseWriter, r *http.Request) {
	instrument, err := instrumentOf(r)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, h.svc.Meta(instrument))
}

// list: ?root=&suffix= devolve 0 ou 1 acorde com shapes; ?q= busca pelo nome
// (sem shapes).
func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	root, suffix := query.Get("root"), query.Get("suffix")
	instrument, err := instrumentOf(r)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}

	switch {
	case root != "" && suffix != "":
		c, err := h.svc.Get(r.Context(), instrument, root, suffix, query.Get("includeHidden") == "1")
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
		items, err := h.svc.Search(r.Context(), instrument, query.Get("q"))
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

func (h *Handler) favorites(w http.ResponseWriter, r *http.Request) {
	instrument, err := instrumentOf(r)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	items, err := h.svc.Favorites(r.Context(), instrument)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) createShape(w http.ResponseWriter, r *http.Request) {
	var in ShapeInput
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	chord, err := h.svc.CreateShape(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusCreated, chord)
}

func (h *Handler) updateShape(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	var in ShapeInput
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	chord, err := h.svc.UpdateShape(r.Context(), id, in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, chord)
}

func (h *Handler) deleteShape(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	if err := h.svc.DeleteShape(r.Context(), id); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteNoContent(w)
}

func (h *Handler) setFavorite(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	var in FavoriteInput
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	shape, err := h.svc.SetFavorite(r.Context(), id, in.IsFavorite)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, shape)
}

func (h *Handler) setHidden(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	var in HiddenInput
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	chord, err := h.svc.SetHidden(r.Context(), id, in.IsHidden)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, chord)
}

func (h *Handler) restore(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	chord, err := h.svc.Restore(r.Context(), id)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, chord)
}
