package desktop

import (
	"fmt"
	"net/url"
	"strings"

	"agrega-musicas/internal/apperr"
)

// Sites que proíbem ser embutidos abrem numa janela nativa colada à área da
// aba. A tela manda o estado desejado inteiro e o sistema operacional acerta o
// resto — criar, fechar, esconder, mostrar e posicionar.

const (
	maxSiteWindows = 20
	minScale       = 0.5
	maxScale       = 4
)

type SiteWindow struct {
	ID  string `json:"id"` // a url da aba
	URL string `json:"url"`
}

// SiteArea é a área da aba em pixels CSS, relativa ao conteúdo da janela do
// app; Scale é o devicePixelRatio da tela.
type SiteArea struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
	Scale  float64 `json:"scale"`
}

type SiteWindowState struct {
	Loaded  []SiteWindow `json:"loaded"`  // janelas que devem existir
	Visible string       `json:"visible"` // id da que aparece ("" = nenhuma)
	Area    SiteArea     `json:"area"`
}

// Validate confere o estado pedido pela tela.
func (s SiteWindowState) Validate() error {
	fields := map[string]string{}

	if len(s.Loaded) > maxSiteWindows {
		fields["loaded"] = fmt.Sprintf("No máximo %d janelas de site", maxSiteWindows)
	}
	ids := map[string]bool{}
	for i, window := range s.Loaded {
		if window.ID == "" {
			fields[fmt.Sprintf("loaded.%d.id", i)] = "Informe o id da aba"
		}
		if !isHTTPURL(window.URL) {
			fields[fmt.Sprintf("loaded.%d.url", i)] = "URL inválida"
		}
		ids[window.ID] = true
	}

	if s.Visible != "" && !ids[s.Visible] {
		fields["visible"] = "A janela visível precisa estar entre as carregadas"
	}

	if s.Area.Scale < minScale || s.Area.Scale > maxScale {
		fields["area.scale"] = "Escala fora do esperado"
	}
	if s.Area.Width < 1 || s.Area.Height < 1 {
		fields["area"] = "Área da aba inválida"
	}

	if len(fields) > 0 {
		return apperr.Validation(fields)
	}
	return nil
}

func isHTTPURL(raw string) bool {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	return err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
}
