package settings

import (
	"net/http"

	"agrega-musicas/internal/api"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/settings/tabs", h.getTabLimits)
	mux.HandleFunc("PUT /api/settings/tabs", h.putTabLimits)
	mux.HandleFunc("GET /api/settings/sites", h.getSites)
	mux.HandleFunc("PUT /api/settings/sites", h.putSites)
	mux.HandleFunc("GET /api/settings/chords", h.getChordSpelling)
	mux.HandleFunc("PUT /api/settings/chords", h.putChordSpelling)
	mux.HandleFunc("GET /api/settings/site-zoom", h.getSiteZoom)
	mux.HandleFunc("PUT /api/settings/site-zoom", h.putSiteZoom)
	mux.HandleFunc("GET /api/settings/sidebar", h.getSidebar)
	mux.HandleFunc("PUT /api/settings/sidebar", h.putSidebar)
	mux.HandleFunc("GET /api/ui-state", h.getUIState)
	mux.HandleFunc("PUT /api/ui-state", h.putUIState)
}

func (h *Handler) getTabLimits(w http.ResponseWriter, r *http.Request) {
	limits, err := h.svc.TabLimits(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, limits)
}

func (h *Handler) putTabLimits(w http.ResponseWriter, r *http.Request) {
	var in TabLimits
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	limits, err := h.svc.SetTabLimits(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, limits)
}

func (h *Handler) getSites(w http.ResponseWriter, r *http.Request) {
	sites, err := h.svc.Sites(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, sites)
}

func (h *Handler) putSites(w http.ResponseWriter, r *http.Request) {
	var in SiteSettings
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	sites, err := h.svc.SetSites(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, sites)
}

func (h *Handler) getChordSpelling(w http.ResponseWriter, r *http.Request) {
	spelling, err := h.svc.ChordSpelling(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, spelling)
}

func (h *Handler) putChordSpelling(w http.ResponseWriter, r *http.Request) {
	var in ChordSpelling
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	spelling, err := h.svc.SetChordSpelling(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, spelling)
}

func (h *Handler) getSiteZoom(w http.ResponseWriter, r *http.Request) {
	zoom, err := h.svc.SiteZoom(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, zoom)
}

func (h *Handler) putSiteZoom(w http.ResponseWriter, r *http.Request) {
	var in SiteZoom
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	zoom, err := h.svc.SetSiteZoom(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, zoom)
}

func (h *Handler) getSidebar(w http.ResponseWriter, r *http.Request) {
	sidebar, err := h.svc.Sidebar(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, sidebar)
}

func (h *Handler) putSidebar(w http.ResponseWriter, r *http.Request) {
	var in SidebarSettings
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	sidebar, err := h.svc.SetSidebar(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, sidebar)
}

func (h *Handler) getUIState(w http.ResponseWriter, r *http.Request) {
	state, err := h.svc.UIState(r.Context())
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, state)
}

func (h *Handler) putUIState(w http.ResponseWriter, r *http.Request) {
	var in UIState
	if err := api.DecodeJSON(r, &in); err != nil {
		api.WriteError(w, r, err)
		return
	}
	state, err := h.svc.SetUIState(r.Context(), in)
	if err != nil {
		api.WriteError(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, state)
}
