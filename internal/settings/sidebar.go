package settings

// Menu lateral configurável (Etapa 21): a ordem das telas e quais aparecem.
// O item "Configurações" não entra aqui — ele é fixo no fim, e é por ele que
// se desfaz qualquer escolha.

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"slices"

	"agrega-musicas/internal/apperr"
)

const keySidebar = "ui.sidebar"

// SidebarIDs é a fonte única de quais telas o usuário pode esconder e
// reordenar, na ordem padrão. Tela nova = uma linha aqui.
var SidebarIDs = []string{"repertoire", "chords", "tabs"}

// Sidebar devolve a ordem salva; valor estragado no banco volta ao padrão.
func (s *Service) Sidebar(ctx context.Context) (SidebarSettings, error) {
	raw, ok, err := s.store.Get(ctx, keySidebar)
	if err != nil {
		return SidebarSettings{}, err
	}
	if !ok {
		return defaultSidebar(), nil
	}

	var saved SidebarSettings
	if err := json.Unmarshal([]byte(raw), &saved); err != nil {
		slog.Warn("menu lateral ilegível; usando o padrão", "error", err)
		return defaultSidebar(), nil
	}
	if fields := validateSidebar(saved); len(fields) > 0 {
		slog.Warn("menu lateral inválido; usando o padrão", "fields", fields)
		return defaultSidebar(), nil
	}
	return completeSidebar(saved), nil
}

func (s *Service) SetSidebar(ctx context.Context, in SidebarSettings) (SidebarSettings, error) {
	if fields := validateSidebar(in); len(fields) > 0 {
		return SidebarSettings{}, apperr.Validation(fields)
	}
	complete := completeSidebar(in)

	raw, err := json.Marshal(complete)
	if err != nil {
		return SidebarSettings{}, err
	}
	if err := s.store.Set(ctx, keySidebar, string(raw)); err != nil {
		return SidebarSettings{}, err
	}
	return complete, nil
}

func defaultSidebar() SidebarSettings {
	items := make([]SidebarItem, 0, len(SidebarIDs))
	for _, id := range SidebarIDs {
		items = append(items, SidebarItem{ID: id, Hidden: false})
	}
	return SidebarSettings{Items: items}
}

func validateSidebar(in SidebarSettings) map[string]string {
	fields := map[string]string{}
	visto := map[string]bool{}
	for i, item := range in.Items {
		key := fmt.Sprintf("items.%d.id", i)
		switch {
		case !slices.Contains(SidebarIDs, item.ID):
			fields[key] = "Tela desconhecida"
		case visto[item.ID]:
			fields[key] = "Tela repetida"
		}
		visto[item.ID] = true
	}
	return fields
}

// completeSidebar acrescenta no fim as telas que não vieram na lista. Assim,
// uma tela nova aparece sozinha para quem já tem preferência salva, em vez de
// sumir do menu.
func completeSidebar(in SidebarSettings) SidebarSettings {
	out := SidebarSettings{Items: make([]SidebarItem, 0, len(SidebarIDs))}
	out.Items = append(out.Items, in.Items...)
	for _, id := range SidebarIDs {
		if !slices.ContainsFunc(out.Items, func(item SidebarItem) bool { return item.ID == id }) {
			out.Items = append(out.Items, SidebarItem{ID: id})
		}
	}
	return out
}
