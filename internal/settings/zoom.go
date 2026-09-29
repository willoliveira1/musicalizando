package settings

// Zoom por site (Etapa 24): cada domínio guarda o seu, como no navegador.
// O Cifra Club pode ficar em 130% para ler a cifra de longe enquanto o
// YouTube segue em 100%.

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"agrega-musicas/internal/apperr"
)

const (
	keySiteZoom = "sites.zoom"

	MinZoom      = 0.5
	MaxZoom      = 3.0
	maxZoomHosts = 200
	maxHostLen   = 255
)

// SiteZoom é o mapa domínio → zoom (1 = tamanho normal).
type SiteZoom struct {
	Items map[string]float64 `json:"items"`
}

func (s *Service) SiteZoom(ctx context.Context) (SiteZoom, error) {
	raw, ok, err := s.store.Get(ctx, keySiteZoom)
	if err != nil {
		return SiteZoom{}, err
	}
	vazio := SiteZoom{Items: map[string]float64{}}
	if !ok {
		return vazio, nil
	}

	var saved SiteZoom
	if err := json.Unmarshal([]byte(raw), &saved); err != nil {
		slog.Warn("zoom dos sites ilegível; usando o padrão", "error", err)
		return vazio, nil
	}
	if saved.Items == nil {
		return vazio, nil
	}
	if fields := validateZoom(saved); len(fields) > 0 {
		slog.Warn("zoom dos sites inválido; usando o padrão", "fields", fields)
		return vazio, nil
	}
	return saved, nil
}

func (s *Service) SetSiteZoom(ctx context.Context, in SiteZoom) (SiteZoom, error) {
	if in.Items == nil {
		in.Items = map[string]float64{}
	}
	if fields := validateZoom(in); len(fields) > 0 {
		return SiteZoom{}, apperr.Validation(fields)
	}

	raw, err := json.Marshal(in)
	if err != nil {
		return SiteZoom{}, err
	}
	if err := s.store.Set(ctx, keySiteZoom, string(raw)); err != nil {
		return SiteZoom{}, err
	}
	return in, nil
}

func validateZoom(in SiteZoom) map[string]string {
	fields := map[string]string{}
	if len(in.Items) > maxZoomHosts {
		fields["items"] = fmt.Sprintf("No máximo %d sites", maxZoomHosts)
		return fields
	}
	for host, zoom := range in.Items {
		switch {
		case host == "" || len(host) > maxHostLen:
			fields["items."+host] = "Domínio inválido"
		case zoom < MinZoom || zoom > MaxZoom:
			fields["items."+host] = fmt.Sprintf("O zoom vai de %.0f%% a %.0f%%", MinZoom*100, MaxZoom*100)
		}
	}
	return fields
}
