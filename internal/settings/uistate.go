package settings

// Estado da área de trabalho que sobrevive ao reiniciar o app: abas abertas,
// aba ativa e sidebar recolhida. Não é bem uma preferência — é a sessão —,
// mas divide o mesmo armazenamento chave/valor.

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/linkinfo"
)

const (
	keyUIState = "ui.state"
	// Trava de segurança para o estado salvo, mesmo com "Sem limite".
	maxSavedTabs = 200
	maxTitleLen  = 300
)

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
