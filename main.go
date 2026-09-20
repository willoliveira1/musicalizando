package main

import (
	"context"
	"embed"
	"log"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"agrega-musicas/internal/appdir"
	"agrega-musicas/internal/backup"
	"agrega-musicas/internal/db"
	"agrega-musicas/internal/desktop"
	"agrega-musicas/internal/logging"
	"agrega-musicas/internal/server"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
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

	if applied, err := backup.ApplyPendingRestore(dataDir); err != nil {
		slog.Error("falha ao aplicar restauração pendente", "error", err)
	} else if applied {
		slog.Info("backup restaurado")
	}

	sqlDB, err := db.Open(appdir.DBPath(dataDir))
	if err != nil {
		slog.Error("falha ao abrir o banco de dados", "error", err)
		log.Fatal(err)
	}

	desk := &wailsDesktop{}

	srv, err := server.New(server.Deps{DB: sqlDB, DataDir: dataDir, Desktop: desk})
	if err != nil {
		slog.Error("falha ao montar o servidor", "error", err)
		log.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())

	// Validação automática no app real (Playwright via CDP): só com
	// AGREGA_REMOTE_DEBUG_PORT definida, e com um perfil do WebView2 separado.
	var windowsOpts application.WindowsOptions
	if port, ok := appdir.RemoteDebugPort(); ok {
		windowsOpts.AdditionalBrowserArgs = []string{"--remote-debugging-port=" + strconv.Itoa(port)}
		windowsOpts.WebviewUserDataPath = appdir.WebviewDir(dataDir)
		slog.Info("depuração remota do WebView2 ligada", "port", port)
	}

	app := application.New(application.Options{
		Windows:     windowsOpts,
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
			cancel()

			shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 20*time.Second)
			defer shutdownCancel()
			if err := srv.Backup.RunIfDirty(shutdownCtx); err != nil {
				slog.Error("falha ao fazer backup ao fechar", "error", err)
			}

			if desk.sites != nil {
				desk.sites.closeAll()
			}
			sqlDB.Close()
			logCloser.Close()
		},
	})
	desk.app = app

	srv.Backup.StartScheduler(ctx)

	// Sabe se a janela está (ou acabou de sair) da tela cheia de um vídeo: um
	// Esc nessa hora nunca pode fechar a aba.
	fullscreen := desktop.NewFullscreenTracker()

	mainWindow := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Agrega Músicas",
		Width:            1280,
		Height:           800,
		MinWidth:         960,
		MinHeight:        600,
		BackgroundColour: application.NewRGB(26, 27, 30),
		URL:              "/",
		// Atalhos nativos pegam a tecla mesmo com o foco dentro de um site
		// embutido (iframe), onde a página do app não recebe o keydown.
		KeyBindings: map[string]func(application.Window){
			"Escape": func(w application.Window) { sendShortcut(w, "escape", fullscreen) },
			"F5":     func(w application.Window) { sendShortcut(w, "reload", fullscreen) },
		},
	})
	desk.sites = newSiteWindows(app, mainWindow)

	mainWindow.OnWindowEvent(events.Windows.WindowFullscreen, func(*application.WindowEvent) {
		slog.Debug("window.fullscreen", "active", true)
		fullscreen.Enter()
	})
	mainWindow.OnWindowEvent(events.Windows.WindowUnFullscreen, func(*application.WindowEvent) {
		slog.Debug("window.fullscreen", "active", false)
		fullscreen.Exit()
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}

// sendShortcut avisa a tela com o evento app-shortcut. Só funciona porque o
// main.tsx importa o @wailsio/runtime (sem ele o ExecJS nunca executa).
func sendShortcut(w application.Window, key string, fullscreen *desktop.FullscreenTracker) {
	inFullscreen := fullscreen.Recent()
	slog.Info("atalho nativo", "key", key, "windowFullscreen", inFullscreen)
	w.ExecJS(desktop.ShortcutJS(key, inFullscreen))
}
