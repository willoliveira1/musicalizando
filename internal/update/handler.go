package update

import (
	"log/slog"
	"net/http"
	"time"

	"musicalizando/internal/api"
)

type Handler struct {
	svc *Service
	// restart reinicia o app depois que a resposta saiu: o reinício fecha a
	// janela, e a tela precisa receber o "reiniciando" antes.
	restart func()
}

func NewHandler(svc *Service, restart func() error) *Handler {
	return &Handler{
		svc: svc,
		restart: func() {
			time.AfterFunc(500*time.Millisecond, func() {
				if err := restart(); err != nil {
					slog.Error("update: falha ao reiniciar", "error", err)
				}
			})
		},
	}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/update", h.status)
	mux.HandleFunc("POST /api/update/check", h.check)
	mux.HandleFunc("POST /api/update/apply", h.apply)
}

func (h *Handler) status(w http.ResponseWriter, _ *http.Request) {
	api.WriteJSON(w, http.StatusOK, h.svc.Status())
}

func (h *Handler) check(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, h.svc.Check(r.Context()))
}

func (h *Handler) apply(w http.ResponseWriter, r *http.Request) {
	if err := h.svc.Apply(r.Context()); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]string{"status": "restarting"})
	h.restart()
}
