// Package clientlog recebe os eventos e erros registrados pela tela e grava
// no mesmo log do Go (source=front), para a depuração ter tudo num lugar só.
package clientlog

type Batch struct {
	Session string  `json:"session"`
	Entries []Entry `json:"entries"`
}

type Entry struct {
	Time   string         `json:"time"`   // ISO-8601, hora na tela
	Level  string         `json:"level"`  // debug | info | warn | error
	Event  string         `json:"event"`  // ex.: "tab.close"
	Fields map[string]any `json:"fields"` // opcional
}
