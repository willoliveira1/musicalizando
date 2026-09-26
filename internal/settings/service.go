package settings

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/linkinfo"
)

const (
	keyMaxOpen   = "tabs.max_open"
	keyMaxLoaded = "tabs.max_loaded"
	keyUIState   = "ui.state"
	keySpelling  = "chords.spelling"
	keyCifraClub = "sites.cifraclub_version"
	keyDarkTheme = "sites.dark_theme"
	unlimited    = "unlimited"

	DefaultMaxOpen   = 10
	DefaultMaxLoaded = 5
	maxOpenCeiling   = 100
	maxLoadedCeiling = 20
	// Trava de segurança para o estado salvo, mesmo com "Sem limite".
	maxSavedTabs = 200
	maxTitleLen  = 300

	SpellingSharp   = "sharp"
	SpellingFlat    = "flat"
	DefaultSpelling = SpellingSharp

	CifraClubCurrent = "current"
	CifraClubLegacy  = "legacy"

	DarkThemeOff = "off"
	DarkThemeOn  = "on"
)

type Service struct{ store *Store }

func NewService(store *Store) *Service { return &Service{store: store} }

// Sites devolve as preferências dos sites; valor estragado no banco volta ao padrão.
func (s *Service) Sites(ctx context.Context) (SiteSettings, error) {
	sites := SiteSettings{CifraClubVersion: CifraClubCurrent, DarkTheme: DarkThemeOff}

	version, ok, err := s.store.Get(ctx, keyCifraClub)
	if err != nil {
		return SiteSettings{}, err
	}
	if ok {
		if version == CifraClubCurrent || version == CifraClubLegacy {
			sites.CifraClubVersion = version
		} else {
			slog.Warn("valor inválido em settings", "key", keyCifraClub, "value", version)
		}
	}

	dark, ok, err := s.store.Get(ctx, keyDarkTheme)
	if err != nil {
		return SiteSettings{}, err
	}
	if ok {
		if dark == DarkThemeOff || dark == DarkThemeOn {
			sites.DarkTheme = dark
		} else {
			slog.Warn("valor inválido em settings", "key", keyDarkTheme, "value", dark)
		}
	}

	return sites, nil
}

func (s *Service) SetSites(ctx context.Context, in SiteSettings) (SiteSettings, error) {
	if in.CifraClubVersion != CifraClubCurrent && in.CifraClubVersion != CifraClubLegacy {
		return SiteSettings{}, apperr.Validation(map[string]string{"cifraClubVersion": "Use current ou legacy"})
	}
	// Campo novo (Etapa 16): quem não manda nada fica com o padrão.
	if in.DarkTheme == "" {
		in.DarkTheme = DarkThemeOff
	}
	if in.DarkTheme != DarkThemeOff && in.DarkTheme != DarkThemeOn {
		return SiteSettings{}, apperr.Validation(map[string]string{"darkTheme": "Use on ou off"})
	}
	if err := s.store.Set(ctx, keyCifraClub, in.CifraClubVersion); err != nil {
		return SiteSettings{}, err
	}
	if err := s.store.Set(ctx, keyDarkTheme, in.DarkTheme); err != nil {
		return SiteSettings{}, err
	}
	return in, nil
}

// ChordSpelling devolve a grafia escolhida; sem valor salvo (ou com valor
// inválido no banco), devolve sustenido.
func (s *Service) ChordSpelling(ctx context.Context) (ChordSpelling, error) {
	raw, ok, err := s.store.Get(ctx, keySpelling)
	if err != nil {
		return ChordSpelling{}, err
	}
	if !ok {
		return ChordSpelling{Spelling: DefaultSpelling}, nil
	}
	if raw != SpellingSharp && raw != SpellingFlat {
		slog.Warn("valor inválido em settings", "key", keySpelling, "value", raw)
		return ChordSpelling{Spelling: DefaultSpelling}, nil
	}
	return ChordSpelling{Spelling: raw}, nil
}

func (s *Service) SetChordSpelling(ctx context.Context, in ChordSpelling) (ChordSpelling, error) {
	if in.Spelling != SpellingSharp && in.Spelling != SpellingFlat {
		return ChordSpelling{}, apperr.Validation(map[string]string{"spelling": "Use sharp ou flat"})
	}
	if err := s.store.Set(ctx, keySpelling, in.Spelling); err != nil {
		return ChordSpelling{}, err
	}
	return in, nil
}

func (s *Service) TabLimits(ctx context.Context) (TabLimits, error) {
	maxOpen := DefaultMaxOpen
	limits := TabLimits{MaxOpen: &maxOpen, MaxLoaded: DefaultMaxLoaded}

	raw, ok, err := s.store.Get(ctx, keyMaxOpen)
	if err != nil {
		return TabLimits{}, err
	}
	if ok {
		if raw == unlimited {
			limits.MaxOpen = nil
		} else if n, convErr := strconv.Atoi(raw); convErr == nil {
			limits.MaxOpen = &n
		} else {
			slog.Warn("valor inválido em settings", "key", keyMaxOpen, "value", raw)
		}
	}

	raw, ok, err = s.store.Get(ctx, keyMaxLoaded)
	if err != nil {
		return TabLimits{}, err
	}
	if ok {
		if n, convErr := strconv.Atoi(raw); convErr == nil {
			limits.MaxLoaded = n
		} else {
			slog.Warn("valor inválido em settings", "key", keyMaxLoaded, "value", raw)
		}
	}

	return limits, nil
}

func (s *Service) SetTabLimits(ctx context.Context, in TabLimits) (TabLimits, error) {
	if fields := validateTabLimits(in); len(fields) > 0 {
		return TabLimits{}, apperr.Validation(fields)
	}

	maxOpen := unlimited
	if in.MaxOpen != nil {
		maxOpen = strconv.Itoa(*in.MaxOpen)
	}
	if err := s.store.Set(ctx, keyMaxOpen, maxOpen); err != nil {
		return TabLimits{}, err
	}
	if err := s.store.Set(ctx, keyMaxLoaded, strconv.Itoa(in.MaxLoaded)); err != nil {
		return TabLimits{}, err
	}
	return in, nil
}

func validateTabLimits(in TabLimits) map[string]string {
	fields := map[string]string{}
	if in.MaxOpen != nil && (*in.MaxOpen < 1 || *in.MaxOpen > maxOpenCeiling) {
		fields["maxOpen"] = fmt.Sprintf("Deve ser de 1 a %d", maxOpenCeiling)
	}
	switch {
	case in.MaxLoaded < 1 || in.MaxLoaded > maxLoadedCeiling:
		fields["maxLoaded"] = fmt.Sprintf("Deve ser de 1 a %d", maxLoadedCeiling)
	case in.MaxOpen != nil && fields["maxOpen"] == "" && in.MaxLoaded > *in.MaxOpen:
		fields["maxLoaded"] = "Não pode ser maior que o máximo de abas abertas"
	}
	return fields
}

func emptyUIState() UIState {
	return UIState{Tabs: []OpenTab{}}
}

// UIState nunca falha por causa do conteúdo salvo: sem valor, ou com valor
// inválido, devolve o estado vazio.
func (s *Service) UIState(ctx context.Context) (UIState, error) {
	raw, ok, err := s.store.Get(ctx, keyUIState)
	if err != nil {
		return UIState{}, err
	}
	if !ok {
		return emptyUIState(), nil
	}

	var state UIState
	if err := json.Unmarshal([]byte(raw), &state); err != nil {
		slog.Warn("estado da interface ilegível; usando estado vazio", "error", err)
		return emptyUIState(), nil
	}
	state = normalizeUIState(state)
	if fields := validateUIState(state); len(fields) > 0 {
		slog.Warn("estado da interface inválido; usando estado vazio", "fields", fields)
		return emptyUIState(), nil
	}
	return state, nil
}

func (s *Service) SetUIState(ctx context.Context, in UIState) (UIState, error) {
	state := normalizeUIState(in)
	if fields := validateUIState(state); len(fields) > 0 {
		return UIState{}, apperr.Validation(fields)
	}

	raw, err := json.Marshal(state)
	if err != nil {
		return UIState{}, err
	}
	if err := s.store.Set(ctx, keyUIState, string(raw)); err != nil {
		return UIState{}, err
	}
	return state, nil
}

func normalizeUIState(in UIState) UIState {
	out := UIState{
		SidebarCollapsed: in.SidebarCollapsed,
		Tabs:             make([]OpenTab, 0, len(in.Tabs)),
		ActiveURL:        in.ActiveURL,
	}
	for _, t := range in.Tabs {
		out.Tabs = append(out.Tabs, OpenTab{
			URL:          t.URL,
			Title:        strings.TrimSpace(t.Title),
			Provider:     linkinfo.DetectProvider(t.URL),
			LastViewedAt: t.LastViewedAt,
		})
	}
	return out
}

// validateUIState protege o iframe do frontend: toda URL de aba vira src de
// iframe, então só http/https com host passam (nunca javascript: e afins).
func validateUIState(state UIState) map[string]string {
	fields := map[string]string{}
	if len(state.Tabs) > maxSavedTabs {
		fields["tabs"] = fmt.Sprintf("No máximo %d abas", maxSavedTabs)
		return fields
	}

	seen := map[string]bool{}
	for i, t := range state.Tabs {
		urlKey := fmt.Sprintf("tabs.%d.url", i)
		switch {
		case !isHTTPURL(t.URL):
			fields[urlKey] = "URL inválida"
		case seen[t.URL]:
			fields[urlKey] = "Aba repetida"
		}
		seen[t.URL] = true

		titleKey := fmt.Sprintf("tabs.%d.title", i)
		switch n := utf8.RuneCountInString(t.Title); {
		case n == 0:
			fields[titleKey] = "Obrigatório"
		case n > maxTitleLen:
			fields[titleKey] = fmt.Sprintf("No máximo %d caracteres", maxTitleLen)
		}

		if _, err := time.Parse(time.RFC3339, t.LastViewedAt); err != nil {
			fields[fmt.Sprintf("tabs.%d.lastViewedAt", i)] = "Data inválida"
		}
	}

	if state.ActiveURL != "" && !seen[state.ActiveURL] {
		fields["activeUrl"] = "Não corresponde a nenhuma aba aberta"
	}
	return fields
}

func isHTTPURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}
