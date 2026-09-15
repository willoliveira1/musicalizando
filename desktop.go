package main

import (
	"os"
	"os/exec"

	"agrega-musicas/internal/desktop"

	"github.com/wailsapp/wails/v3/pkg/application"
)

var _ desktop.Desktop = (*wailsDesktop)(nil)

// wailsDesktop implementa desktop.Desktop usando o Wails. O campo app é
// preenchido logo após application.New, porque o router (que usa
// wailsDesktop) é criado antes da aplicação.
type wailsDesktop struct {
	app *application.App
}

func (d *wailsDesktop) ChooseDirectory(title string) (string, error) {
	return d.app.Dialog.OpenFile().
		CanChooseDirectories(true).
		CanChooseFiles(false).
		SetTitle(title).
		PromptForSingleSelection()
}

func (d *wailsDesktop) OpenURL(url string) error {
	return d.app.Browser.OpenURL(url)
}

func (d *wailsDesktop) Restart() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	if err := exec.Command(exe).Start(); err != nil {
		return err
	}
	d.app.Quit()
	return nil
}
