package songs

const (
	// StatusNone: música ainda sem classificação (importação em lote).
	StatusNone        = "none"
	StatusWantToLearn = "want_to_learn"
	StatusLearning    = "learning"
	StatusLearned     = "learned"
)

// StatusOrder é a fonte única dos status: quais existem e em que ordem o
// aprendizado avança. É ela que vale na validação, na ordenação da lista
// (ORDER BY status) e na tela, que pede esta lista em GET /api/songs/statuses.
// Acrescentar um estado é acrescentar uma linha aqui.
var StatusOrder = []string{StatusNone, StatusWantToLearn, StatusLearning, StatusLearned}

// Song é a representação pública (JSON) de uma música do repertório.
type Song struct {
	ID     int64  `json:"id"`
	Title  string `json:"title"`
	Artist string `json:"artist"`
	Status string `json:"status"`
	// Genre é o estilo musical; "" = sem estilo.
	Genre     string     `json:"genre"`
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
	Genre  string      `json:"genre"`
	Notes  string      `json:"notes"`
	Links  []LinkInput `json:"links"`
}

// StatusInput é o corpo do atalho de trocar o status pela lista.
type StatusInput struct {
	Status string `json:"status"`
}

// GenreInput é o corpo do atalho de trocar o estilo pela lista.
type GenreInput struct {
	Genre string `json:"genre"`
}

type LinkInput struct {
	URL string `json:"url"`
}

// Filter são os parâmetros de listagem (GET /api/songs).
type Filter struct {
	Q      string
	Status string
	// Sort: title, artist, status ou genre. Dir: asc ou desc. Valor
	// desconhecido cai no padrão (artist, asc) — a lista nunca quebra por
	// causa de um parâmetro ruim.
	Sort string
	Dir  string
}

// linkRow é o link já validado, pronto para gravar (provider calculado,
// posição implícita pela ordem no slice).
type linkRow struct {
	URL      string
	Provider string
}
