// Package server monta a API inteira, registrando todos os módulos de domínio.
// O main.go e o cmd/testserver usam a mesma função: todo módulo novo das
// próximas etapas é registrado aqui, não no main.go.
package server

import (
	"database/sql"
	"net/http"

	"agrega-musicas/internal/api"
	"agrega-musicas/internal/backup"
	"agrega-musicas/internal/clientlog"
	"agrega-musicas/internal/desktop"
	"agrega-musicas/internal/linkinfo"
	"agrega-musicas/internal/settings"
	"agrega-musicas/internal/songs"
)

// Deps são as dependências externas da API: o main.go passa as reais, o
// cmd/testserver as de teste.
type Deps struct {
	DB      *sql.DB
	DataDir string
	Desktop desktop.Desktop
}

type Server struct {
	Handler http.Handler
	Backup  *backup.Service
}

func New(d Deps) (*Server, error) {
	st := settings.NewStore(d.DB)
	backupSvc := backup.NewService(d.DB, st, d.DataDir)
	backupHandler := backup.NewHandler(backupSvc, d.Desktop)
	desktopHandler := desktop.NewHandler(d.Desktop)
	songsHandler := songs.NewHandler(songs.NewService(songs.NewRepository(d.DB)))
	linkInfoHandler := linkinfo.NewHandler(linkinfo.NewService())
	settingsHandler := settings.NewHandler(settings.NewService(st))
	clientLogHandler := clientlog.NewHandler(clientlog.NewService(nil))

	handler := api.NewRouter(backupSvc, backupHandler, desktopHandler, songsHandler, linkInfoHandler, settingsHandler, clientLogHandler)

	return &Server{Handler: handler, Backup: backupSvc}, nil
}
