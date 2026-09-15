package desktop

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"agrega-musicas/internal/api"
	"agrega-musicas/internal/apperr"
)

type Handler struct {
	desktop Desktop
}

func NewHandler(d Desktop) *Handler {
	return &Handler{desktop: d}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/desktop/restart", h.restart)
	mux.HandleFunc("POST /api/desktop/open-url", h.openURL)
}

func (h *Handler) restart(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusAccepted)
	go func() {
		time.Sleep(300 * time.Millisecond)
		if err := h.desktop.Restart(); err != nil {
			slog.Error("falha ao reiniciar", "error", err)
		}
	}()
}

type openURLRequest struct {
	URL string `json:"url"`
}

func (h *Handler) openURL(w http.ResponseWriter, r *http.Request) {
	var req openURLRequest
	if err := api.DecodeJSON(r, &req); err != nil {
		api.WriteError(w, r, err)
		return
	}
	if !strings.HasPrefix(req.URL, "http://") && !strings.HasPrefix(req.URL, "https://") {
		api.WriteError(w, r, apperr.Validation(map[string]string{"url": "URL inválida"}))
		return
	}
	if err := h.desktop.OpenURL(req.URL); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteNoContent(w)
}
