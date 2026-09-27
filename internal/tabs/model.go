// Package tabs guarda as tablaturas. O conteúdo (colunas, técnicas) é modelado
// no frontend e chega aqui como JSON: o backend só confere o formato geral.
package tabs

import "encoding/json"

// Instrumentos que a tablatura aceita, com o número de cordas de cada um
// (Etapa 22). É a fonte única: o front tem a mesma lista para as afinações.
const (
	InstrumentGuitar  = "guitar"
	InstrumentBass    = "bass"
	InstrumentUkulele = "ukulele"
)

var stringsPerInstrument = map[string]int{
	InstrumentGuitar:  6,
	InstrumentBass:    4,
	InstrumentUkulele: 4,
}

type Tab struct {
	ID    int64  `json:"id"`
	Title string `json:"title"`
	// Instrument: guitar (6 cordas), bass ou ukulele (4).
	Instrument string          `json:"instrument"`
	Tuning     []string        `json:"tuning"` // índice 0 = corda de número mais alto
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
	Instrument string `json:"instrument"`
	TuningName string `json:"tuningName"`
	BPM        int    `json:"bpm"`
	UpdatedAt  string `json:"updatedAt"`
}

type Input struct {
	Title      string          `json:"title"`
	Instrument string          `json:"instrument"`
	Tuning     []string        `json:"tuning"`
	TuningName string          `json:"tuningName"`
	BPM        int             `json:"bpm"`
	Content    json.RawMessage `json:"content"`
}
