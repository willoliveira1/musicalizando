// Package server monta a API inteira, registrando todos os módulos de domínio.
// O main.go e o cmd/testserver usam a mesma função: todo módulo novo das
// próximas etapas é registrado aqui, não no main.go.
package server

import (
	"context"
	"database/sql"
	"log/slog"
	"net/http"

	"musicalizando/internal/api"
	"musicalizando/internal/backup"
	"musicalizando/internal/changelog"
	"musicalizando/internal/chords"
	"musicalizando/internal/clientlog"
	"musicalizando/internal/desktop"
	"musicalizando/internal/linkinfo"
	"musicalizando/internal/settings"
	"musicalizando/internal/songs"
	"musicalizando/internal/tabs"
	"musicalizando/internal/update"
	"musicalizando/internal/version"
	"musicalizando/internal/webview"
)

// Deps são as dependências externas da API: o main.go passa as reais, o
// cmd/testserver as de teste.
type Deps struct {
	DB      *sql.DB
	DataDir string
	Desktop desktop.Desktop
	// DevToolsPort é a porta de depuração do WebView2; 0 = sem depuração
	// (testes de interface), e aí a tela abre sem o remendo de cookies.
	DevToolsPort int
	// Update configura a atualização pelo GitHub (Etapa 31). Vazio = sem
	// release nenhuma e sem troca do .exe, que é o que o testserver quer.
	Update update.Config
}

type Server struct {
	Handler http.Handler
	Backup  *backup.Service
}

func New(d Deps) (*Server, error) {
	st := settings.NewStore(d.DB)
	backupSvc := backup.NewService(d.DB, st, d.DataDir)
	backupHandler := backup.NewHandler(backupSvc, d.Desktop)
	desktopHandler := desktop.NewHandler(d.Desktop, d.DataDir)
	songsHandler := songs.NewHandler(songs.NewService(songs.NewRepository(d.DB)))
	linkInfoHandler := linkinfo.NewHandler(linkinfo.NewService())
	settingsHandler := settings.NewHandler(settings.NewService(st))
	clientLogHandler := clientlog.NewHandler(clientlog.NewService(nil))

	// Carrega o chords-db na primeira execução (e em cada banco novo dos testes).
	if err := chords.Seed(context.Background(), d.DB); err != nil {
		return nil, err
	}
	// E põe o dicionário em dia a cada início, sem tocar no que é do usuário
	// (Etapa 18: correção de forma não apaga mais as formas próprias).
	if gravadas, err := chords.SyncSeed(context.Background(), d.DB); err != nil {
		return nil, err
	} else if gravadas > 0 {
		slog.Info("chords.seed_sync", "shapes", gravadas)
	}
	chordsSvc, err := chords.NewService(chords.NewRepository(d.DB))
	if err != nil {
		return nil, err
	}
	chordsHandler := chords.NewHandler(chordsSvc)
	tabsHandler := tabs.NewHandler(tabs.NewService(tabs.NewRepository(d.DB)))
	webviewHandler := webview.NewHandler(webview.NewService(d.DevToolsPort))
	changelogHandler := changelog.NewHandler()

	if d.Update.Current == "" {
		d.Update.Current = version.Version
	}
	updateSvc := update.NewService(d.Update)
	updateSvc.StartupCheck(context.Background())
	updateHandler := update.NewHandler(updateSvc, func() error { return d.Desktop.Restart() })

	handler := api.NewRouter(backupSvc, d.DataDir, backupHandler, desktopHandler, songsHandler, linkInfoHandler, settingsHandler, clientLogHandler, chordsHandler, tabsHandler, webviewHandler, changelogHandler, updateHandler)

	return &Server{Handler: handler, Backup: backupSvc}, nil
}
