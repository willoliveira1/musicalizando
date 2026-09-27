// Package chords é o dicionário de acordes: dados do chords-db carregados no
// banco na primeira execução, com casas sempre absolutas.
package chords

type Shape struct {
	ID         int64 `json:"id"`
	Frets      []int `json:"frets"`   // 6 casas absolutas, índice 0 = 6ª corda; -1 = abafada, 0 = solta
	Fingers    []int `json:"fingers"` // 0..4 (0 = sem dedo)
	Barres     []int `json:"barres"`  // casas absolutas com pestana
	IsCustom   bool  `json:"isCustom"`
	IsFavorite bool  `json:"isFavorite"`
	IsHidden   bool  `json:"isHidden"`
}

type Chord struct {
	ID int64 `json:"id"`
	// Instrument: guitar ou ukulele (o baixo não tem dicionário — Etapa 22).
	Instrument string  `json:"instrument"`
	Root       string  `json:"root"`
	Suffix     string  `json:"suffix"`
	Name       string  `json:"name"`
	Shapes     []Shape `json:"shapes,omitempty"`
}

type SuffixMeta struct {
	Suffix string `json:"suffix"`
	Label  string `json:"label"`
}

type Meta struct {
	Roots    []string     `json:"roots"`
	Suffixes []SuffixMeta `json:"suffixes"`
}

// ShapeInput é o corpo de criação/edição de um shape próprio.
type ShapeInput struct {
	Instrument string `json:"instrument"`
	Root       string `json:"root"`
	Suffix     string `json:"suffix"`
	Frets      []int  `json:"frets"`
	Fingers    []int  `json:"fingers"`
	Barres     []int  `json:"barres"`
}

type HiddenInput struct {
	IsHidden bool `json:"isHidden"`
}

type FavoriteInput struct {
	IsFavorite bool `json:"isFavorite"`
}
