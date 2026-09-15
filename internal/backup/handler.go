package backup

import (
	"net/http"

	"agrega-musicas/internal/api"
	"agrega-musicas/internal/desktop"
)

type Handler struct {
	svc     *Service
	desktop desktop.Desktop
}

func NewHandler(svc *Service, d desktop.Desktop) *Handler {
	return &Handler{svc: svc, desktop: d}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/backup", h.status)
	mux.HandleFunc("POST /api/backup/choose-dir", h.chooseDir)
	mux.HandleFunc("PUT /api/backup/dir", h.setDir)
	mux.HandleFunc("POST /api/backup/run", h.run)
	mux.HandleFunc("GET /api/backup/files", h.files)
	mux.HandleFunc("POST /api/backup/restore", h.restore)
}

func (h *Handler) writeStatus(w http.ResponseWriter, r *http.Request) {
	status, err := h.svc.Status(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, status)
}

func (h *Handler) status(w http.ResponseWriter, r *http.Request) {
	h.writeStatus(w, r)
}

func (h *Handler) chooseDir(w http.ResponseWriter, r *http.Request) {
	dir, err := h.desktop.ChooseDirectory("Escolher pasta de backup")
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	if dir != "" {
		if err := h.svc.SetDir(r.Context(), dir); err != nil {
			api.WriteError(w, r, err)
			return
		}
	}
	h.writeStatus(w, r)
}

type setDirRequest struct {
	Dir string `json:"dir"`
}

func (h *Handler) setDir(w http.ResponseWriter, r *http.Request) {
	var req setDirRequest
	if err := api.DecodeJSON(r, &req); err != nil {
		api.WriteError(w, r, err)
		return
	}
	if err := h.svc.SetDir(r.Context(), req.Dir); err != nil {
		api.WriteError(w, r, err)
		return
	}
	h.writeStatus(w, r)
}

func (h *Handler) run(w http.ResponseWriter, r *http.Request) {
	status, err := h.svc.RunNow(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, status)
}

func (h *Handler) files(w http.ResponseWriter, r *http.Request) {
	files, err := h.svc.List(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": files})
}

type restoreRequest struct {
	Name string `json:"name"`
}

func (h *Handler) restore(w http.ResponseWriter, r *http.Request) {
	var req restoreRequest
	if err := api.DecodeJSON(r, &req); err != nil {
		api.WriteError(w, r, err)
		return
	}
	if err := h.svc.PrepareRestore(r.Context(), req.Name); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"restartRequired": true})
}
