package settings

// TabLimits são os limites de abas configuráveis pelo usuário.
type TabLimits struct {
	MaxOpen   *int `json:"maxOpen"` // nil = sem limite
	MaxLoaded int  `json:"maxLoaded"`
}

// UIState é o estado da área de trabalho que sobrevive ao reiniciar o app.
type UIState struct {
	SidebarCollapsed bool      `json:"sidebarCollapsed"`
	Tabs             []OpenTab `json:"tabs"`
	ActiveURL        string    `json:"activeUrl"` // "" = nenhuma aba ativa
}

type OpenTab struct {
	URL          string `json:"url"`
	Title        string `json:"title"`
	Provider     string `json:"provider"`     // sempre recalculado pelo backend
	LastViewedAt string `json:"lastViewedAt"` // ISO-8601
}
