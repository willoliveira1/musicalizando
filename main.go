package main

import (
	"embed"
	"log"
	"log/slog"
	"net/http"
	"strings"

	"agrega-musicas/internal/appdir"
	"agrega-musicas/internal/db"
	"agrega-musicas/internal/logging"
	"agrega-musicas/internal/server"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	dataDir, err := appdir.DataDir()
	if err != nil {
		log.Fatal(err)
	}

	logger, logCloser, err := logging.Setup(appdir.LogsDir(dataDir), appdir.IsDev)
	if err != nil {
		log.Fatal(err)
	}
	_ = logger

	sqlDB, err := db.Open(appdir.DBPath(dataDir))
	if err != nil {
		slog.Error("falha ao abrir o banco de dados", "error", err)
		log.Fatal(err)
	}

	srv, err := server.New(server.Deps{DB: sqlDB, DataDir: dataDir})
	if err != nil {
		slog.Error("falha ao montar o servidor", "error", err)
		log.Fatal(err)
	}

	app := application.New(application.Options{
		Name:        "Agrega Músicas",
		Description: "Repertório, acordes e tablaturas",
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
			Middleware: func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if strings.HasPrefix(r.URL.Path, "/api/") {
						srv.Handler.ServeHTTP(w, r)
						return
					}
					next.ServeHTTP(w, r)
				})
			},
		},
		OnShutdown: func() {
			sqlDB.Close()
			logCloser.Close()
		},
	})

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Agrega Músicas",
		Width:            1280,
		Height:           800,
		MinWidth:         960,
		MinHeight:        600,
		BackgroundColour: application.NewRGB(26, 27, 30),
		URL:              "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
