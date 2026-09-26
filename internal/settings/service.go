// Package settings guarda as preferências do usuário e o estado da área de
// trabalho, cada assunto no seu arquivo (sites.go, chords.go, tabs.go,
// uistate.go). O vai-e-vem comum a toda preferência simples está em
// preference.go.
package settings

type Service struct{ store *Store }

func NewService(store *Store) *Service { return &Service{store: store} }
