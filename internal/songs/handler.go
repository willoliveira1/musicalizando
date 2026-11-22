package songs

import (
	"net/http"

	"agrega-musicas/internal/api"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/songs", h.list)
	mux.HandleFunc("POST /api/songs", h.create)
	// Vem antes de {id} por ser um caminho literal (o mux escolhe o mais específico).
	mux.HandleFunc("GET /api/songs/genres", h.genres)
	mux.HandleFunc("GET /api/songs/statuses", h.statuses)
	mux.HandleFunc("GET /api/songs/{id}", h.get)
	mux.HandleFunc("PUT /api/songs/{id}", h.update)
	mux.HandleFunc("PATCH /api/songs/{id}/status", h.updateStatus)
	mux.HandleFunc("PATCH /api/songs/{id}/genre", h.updateGenre)
	mux.HandleFunc("DELETE /api/songs/{id}", h.delete)
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	f := Filter{
		Q:      r.URL.Query().Get("q"),
		Status: r.URL.Query().Get("status"),
		Sort:   r.URL.Query().Get("sort"),
		Dir:    r.URL.Query().Get("dir"),
	}
	items, err := h.svc.List(r.Context(), f)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	var in Input
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	song, merged, err := h.svc.Create(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	// 200 quando os links entraram numa música que já existia, 201 quando a
	// música nasceu agora: é por aí que a tela escolhe o que avisar.
	if merged {
		api.WriteJSON(w, http.StatusOK, song)
		return
	}
	api.WriteJSON(w, http.StatusCreated, song)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	song, err := h.svc.Get(r.Context(), id)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, song)
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	var in Input
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	song, err := h.svc.Update(r.Context(), id, in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, song)
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	if err := h.svc.Delete(r.Context(), id); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteNoContent(w)
}

func (h *Handler) updateStatus(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	var in StatusInput
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	song, err := h.svc.UpdateStatus(r.Context(), id, in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, song)
}

func (h *Handler) updateGenre(w http.ResponseWriter, r *http.Request) {
	id, err := api.PathID(r, "id")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	var in GenreInput
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	song, err := h.svc.UpdateGenre(r.Context(), id, in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, song)
}

// statuses evita que a tela repita a lista de status e a ordem do aprendizado.
func (h *Handler) statuses(w http.ResponseWriter, _ *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": StatusOrder})
}

func (h *Handler) genres(w http.ResponseWriter, r *http.Request) {
	genres, err := h.svc.Genres(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": genres})
}
