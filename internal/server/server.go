// Package server monta a API inteira, registrando todos os módulos de domínio.
// O main.go e o cmd/testserver usam a mesma função: todo módulo novo das
// próximas etapas é registrado aqui, não no main.go.
package server

import (
	"database/sql"
	"net/http"

	"agrega-musicas/internal/api"
)

// Deps são as dependências externas da API: o main.go passa as reais, o
// cmd/testserver as de teste.
type Deps struct {
	DB      *sql.DB
	DataDir string
}

type Server struct {
	Handler http.Handler
}

func New(d Deps) (*Server, error) {
	return &Server{Handler: api.NewRouter()}, nil
}
