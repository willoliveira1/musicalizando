// Package tabs guarda as tablaturas. O conteúdo (colunas, técnicas) é modelado
// no frontend e chega aqui como JSON: o backend só confere o formato geral.
package tabs

import "encoding/json"

type Tab struct {
	ID         int64           `json:"id"`
	Title      string          `json:"title"`
	Tuning     []string        `json:"tuning"` // índice 0 = 6ª corda
	TuningName string          `json:"tuningName"`
	BPM        int             `json:"bpm"`
	Content    json.RawMessage `json:"content"`
	CreatedAt  string          `json:"createdAt"`
	UpdatedAt  string          `json:"updatedAt"`
}

// ListItem é a linha da lista de tablaturas (sem o conteúdo).
type ListItem struct {
	ID         int64  `json:"id"`
	Title      string `json:"title"`
	TuningName string `json:"tuningName"`
	BPM        int    `json:"bpm"`
	UpdatedAt  string `json:"updatedAt"`
}

type Input struct {
	Title      string          `json:"title"`
	Tuning     []string        `json:"tuning"`
	TuningName string          `json:"tuningName"`
	BPM        int             `json:"bpm"`
	Content    json.RawMessage `json:"content"`
}
