package main

import (
	"context"
	"embed"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"musicalizando/internal/appdir"
	"musicalizando/internal/backup"
	"musicalizando/internal/db"
	"musicalizando/internal/desktop"
	"musicalizando/internal/logging"
	"musicalizando/internal/server"
	"musicalizando/internal/update"
	"musicalizando/internal/version"
	"musicalizando/internal/webview"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	// Prova de que o .exe abre, usada pela atualização (Etapa 31) antes de
	// trocar o instalado: responde e sai antes de tocar em banco, log ou janela.
	if len(os.Args) == 2 && os.Args[1] == update.SelfTestFlag {
		fmt.Println(update.SelfTestOutput(version.Version))
		return
	}

	// Reiniciado pela atualização ou pela restauração de backup: espera o
	// processo antigo fechar antes de abrir banco e janela. Com os dois ao
	// mesmo tempo, o WebView2 do novo não cria a janela e o app some.
	waitedPid, waitOK := 0, true
	if pid, ok := update.ParseWait(os.Args[1:]); ok {
		waitedPid = pid
		waitOK = update.WaitForExit(pid, 30*time.Second)
	}

	// Lido antes de tudo: uma atualização renomeia o .exe em execução.
	exePath, err := os.Executable()
	if err != nil {
		log.Fatal(err)
	}

	dataDir, err := appdir.DataDir()
	if err != nil {
		log.Fatal(err)
	}

	logger, logCloser, err := logging.Setup(appdir.LogsDir(dataDir), appdir.IsDev)
	if err != nil {
		log.Fatal(err)
	}
	_ = logger
	if waitedPid != 0 {
		slog.Info("reinício: processo anterior", "pid", waitedPid, "fechou", waitOK)
	}

	// Sobras da atualização anterior, removidas antes de abrir banco e janela.
	// Enquanto o musicalizando-antigo.exe não sai, o processo antigo ainda está
	// rodando: esperar aqui protege também quem foi reiniciado por uma versão
	// que não passa o --esperar-processo (1.15.2 e anteriores).
	update.CleanupLeftovers(exePath, 20*time.Second)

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


	desk := &wailsDesktop{exePath: exePath}

	// Canal de depuração do WebView2, escutando só em 127.0.0.1: é por ele que
	// a tela instala o remendo que faz os sites embutidos gravarem cookies
	// (Etapa 15). A validação automática pede uma porta fixa por variável.
	devToolsPort, ownProfile := appdir.RemoteDebugPort()
	if !ownProfile {
		if port, portErr := webview.FreePort(); portErr == nil {
			devToolsPort = port
		} else {
			slog.Warn("sem porta livre para o DevTools; os sites ficam sem cookies", "error", portErr)
		}
	}

	srv, err := server.New(server.Deps{
		DB:           sqlDB,
		DataDir:      dataDir,
		Desktop:      desk,
		DevToolsPort: devToolsPort,
		Update: update.Config{
			// MUSICALIZANDO_UPDATE_URL troca o GitHub por um servidor local
			// (validação automática no app real).
			Source:   update.NewGitHubSource(os.Getenv("MUSICALIZANDO_UPDATE_URL"), "Musicalizando/"+version.Version),
			ExePath:  exePath,
			Current:  version.Version,
			CanApply: !appdir.IsDev,
		},
	})
	if err != nil {
		slog.Error("falha ao montar o servidor", "error", err)
		log.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())

	var windowsOpts application.WindowsOptions
	if devToolsPort > 0 {
		windowsOpts.AdditionalBrowserArgs = []string{
			"--remote-debugging-port=" + strconv.Itoa(devToolsPort),
			// Só a tela do app pode abrir o canal; conteúdo de site, nunca.
			"--remote-allow-origins=" + webview.AppOrigin,
			// Sem separar sites em processos, o script instalado pela tela
			// alcança as páginas dentro das abas.
			"--disable-site-isolation-trials",
			"--disable-features=IsolateOrigins,site-per-process",
		}
		slog.Info("webview.devtools", "port", devToolsPort)
	}
	// Validação automática no app real: perfil do WebView2 separado.
	if ownProfile {
		windowsOpts.WebviewUserDataPath = appdir.WebviewDir(dataDir)
	}

	app := application.New(application.Options{
		Windows:     windowsOpts,
		Name:        "Musicalizando",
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
		Title:            "Musicalizando",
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
			// Zoom dos sites (Etapa 24). O "+" aparece como "=" ou como
			// "plus" dependendo do teclado, então os dois são registrados.
			"ctrl+=":    func(w application.Window) { sendShortcut(w, "zoomIn", fullscreen) },
			"ctrl+plus": func(w application.Window) { sendShortcut(w, "zoomIn", fullscreen) },
			"ctrl+-":    func(w application.Window) { sendShortcut(w, "zoomOut", fullscreen) },
			"ctrl+0":    func(w application.Window) { sendShortcut(w, "zoomReset", fullscreen) },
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
