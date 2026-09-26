package settings

// TabLimits são os limites de abas configuráveis pelo usuário.
type TabLimits struct {
	MaxOpen   *int `json:"maxOpen"` // nil = sem limite
	MaxLoaded int  `json:"maxLoaded"`
}

// ChordSpelling diz como os nomes de acordes aparecem na tela: com sustenido
// (padrão, igual aos dados) ou com bemol. Só muda a exibição.
type ChordSpelling struct {
	Spelling string `json:"spelling"` // "sharp" | "flat"
}

// SiteSettings são as preferências dos sites embutidos.
type SiteSettings struct {
	// CifraClubVersion: "current" (padrão) ou "legacy" (a versão anterior do
	// site, com menos propaganda). Aplicada pelo cookie tabpage.
	CifraClubVersion string `json:"cifraClubVersion"`
	// DarkTheme: "off" (padrão) ou "on". Ligado, o app diz aos sites que o
	// usuário prefere tema escuro; quem tem tema escuro passa a abrir escuro.
	DarkTheme string `json:"darkTheme"`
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
