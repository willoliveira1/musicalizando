package main

import (
	"log/slog"
	"os"
	"os/exec"
	"time"

	"musicalizando/internal/desktop"
	"musicalizando/internal/update"

	"github.com/wailsapp/wails/v3/pkg/application"
)

var _ desktop.Desktop = (*wailsDesktop)(nil)

// wailsDesktop implementa desktop.Desktop usando o Wails. O campo app é
// preenchido logo após application.New, porque o router (que usa
// wailsDesktop) é criado antes da aplicação.
type wailsDesktop struct {
	app *application.App
	// Janelas dos sites que proíbem ser embutidos (Etapa 14); nil até a
	// janela principal existir.
	sites *siteWindows
	// exePath é o .exe que abriu, lido antes de qualquer atualização.
	exePath string
}

func (d *wailsDesktop) ChooseDirectory(title string) (string, error) {
	return d.app.Dialog.OpenFile().
		CanChooseDirectories(true).
		CanChooseFiles(false).
		SetTitle(title).
		PromptForSingleSelection()
}

// SaveTextFile abre o diálogo de salvar e grava o texto com quebras do Windows.
func (d *wailsDesktop) SaveTextFile(suggestedName, content string) (string, error) {
	path, err := d.app.Dialog.SaveFile().
		SetFilename(suggestedName).
		AddFilter("Texto", "*.txt").
		CanCreateDirectories(true).
		PromptForSingleSelection()
	if err != nil || path == "" {
		return "", err
	}
	if err := os.WriteFile(path, []byte(desktop.WindowsText(content)), 0o644); err != nil {
		return "", err
	}
	return path, nil
}

// OpenPath abre a pasta no Explorer do Windows.
func (d *wailsDesktop) OpenPath(path string) error {
	return exec.Command("explorer.exe", path).Start()
}

// SyncSiteWindows leva as janelas de site ao estado pedido pela tela.
func (d *wailsDesktop) SyncSiteWindows(state desktop.SiteWindowState) error {
	if d.sites == nil {
		return nil // a janela principal ainda não existe
	}
	return d.sites.Sync(state)
}

func (d *wailsDesktop) OpenURL(url string) error {
	return d.app.Browser.OpenURL(url)
}

func (d *wailsDesktop) Restart() error {
	// O caminho lido na abertura: depois de uma atualização (Etapa 31) o .exe
	// em execução foi renomeado para musicalizando-antigo.exe, e é o novo, no
	// caminho original, que precisa abrir.
	exe := d.exePath
	if exe == "" {
		var err error
		if exe, err = os.Executable(); err != nil {
			return err
		}
	}
	// O novo espera este processo terminar antes de abrir (update.WaitFlag).
	if err := exec.Command(exe, update.WaitArgs(os.Getpid())...).Start(); err != nil {
		return err
	}
	// Se o fechamento normal travar, sai à força: o novo está esperando, e
	// a tela ficaria parada em "Reiniciando…" (aconteceu na 1.15.0 → 1.15.2).
	time.AfterFunc(15*time.Second, func() {
		slog.Warn("reinício: o app não fechou em 15 s, saindo à força")
		os.Exit(0)
	})
	slog.Info("reinício: fechando para o processo novo abrir")
	d.app.Quit()
	return nil
}
