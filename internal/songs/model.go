package songs

const (
	// StatusNone: música ainda sem classificação (importação em lote).
	StatusNone        = "none"
	StatusWantToLearn = "want_to_learn"
	StatusLearning    = "learning"
	StatusLearned     = "learned"
)

// Song é a representação pública (JSON) de uma música do repertório.
type Song struct {
	ID        int64      `json:"id"`
	Title     string     `json:"title"`
	Artist    string     `json:"artist"`
	Status    string     `json:"status"`
	Notes     string     `json:"notes"`
	Links     []SongLink `json:"links"`
	CreatedAt string     `json:"createdAt"`
	UpdatedAt string     `json:"updatedAt"`
}

type SongLink struct {
	ID       int64  `json:"id"`
	URL      string `json:"url"`
	Provider string `json:"provider"`
}

// Input é o corpo de entrada de POST e PUT.
type Input struct {
	Title  string      `json:"title"`
	Artist string      `json:"artist"`
	Status string      `json:"status"`
	Notes  string      `json:"notes"`
	Links  []LinkInput `json:"links"`
}

// StatusInput é o corpo do atalho de trocar o status pela lista.
type StatusInput struct {
	Status string `json:"status"`
}

type LinkInput struct {
	URL string `json:"url"`
}

// Filter são os parâmetros de listagem (GET /api/songs).
type Filter struct {
	Q      string
	Status string
	Sort   string
}

// linkRow é o link já validado, pronto para gravar (provider calculado,
// posição implícita pela ordem no slice).
type linkRow struct {
	URL      string
	Provider string
}
