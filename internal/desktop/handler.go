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
	dataDir string
}

func NewHandler(d Desktop, dataDir string) *Handler {
	return &Handler{desktop: d, dataDir: dataDir}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/desktop/restart", h.restart)
	mux.HandleFunc("POST /api/desktop/open-url", h.openURL)
	mux.HandleFunc("POST /api/desktop/save-text", h.saveText)
	mux.HandleFunc("POST /api/desktop/open-data-dir", h.openDataDir)
	mux.HandleFunc("PUT /api/site-windows", h.syncSiteWindows)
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

type saveTextRequest struct {
	SuggestedName string `json:"suggestedName"`
	Content       string `json:"content"`
}

// saveText abre o diálogo de salvar do sistema; path vazio = o usuário cancelou.
func (h *Handler) saveText(w http.ResponseWriter, r *http.Request) {
	var req saveTextRequest
	if err := api.DecodeJSON(r, &req); err != nil {
		api.WriteError(w, r, err)
		return
	}
	if strings.TrimSpace(req.SuggestedName) == "" {
		api.WriteError(w, r, apperr.Validation(map[string]string{"suggestedName": "Informe o nome do arquivo"}))
		return
	}
	path, err := h.desktop.SaveTextFile(req.SuggestedName, req.Content)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]string{"path": path})
}

// openDataDir abre no Explorer a pasta onde ficam banco, logs e backups locais.
func (h *Handler) openDataDir(w http.ResponseWriter, r *http.Request) {
	if err := h.desktop.OpenPath(h.dataDir); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteNoContent(w)
}

// syncSiteWindows recebe o estado desejado das janelas de site (quais existem,
// qual aparece e onde é a área da aba).
func (h *Handler) syncSiteWindows(w http.ResponseWriter, r *http.Request) {
	var state SiteWindowState
	if err := api.DecodeJSON(r, &state); err != nil {
		api.WriteError(w, r, err)
		return
	}
	if err := state.Validate(); err != nil {
		api.WriteError(w, r, err)
		return
	}
	if err := h.desktop.SyncSiteWindows(state); err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteNoContent(w)
}
