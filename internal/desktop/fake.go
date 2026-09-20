package desktop

// Fake implementa Desktop para testes, sem depender do Wails.
type Fake struct {
	ChosenDir  string
	OpenedURLs []string
	Restarted  bool
	// SavePath é o caminho devolvido por SaveTextFile ("" simula cancelar).
	SavePath    string
	SavedTexts  []SavedText
	OpenedPaths []string
	// Último estado pedido pela tela, para os testes conferirem.
	SiteWindowStates []SiteWindowState
}

type SavedText struct {
	Name    string
	Content string
}

func (f *Fake) ChooseDirectory(title string) (string, error) {
	return f.ChosenDir, nil
}

func (f *Fake) OpenURL(url string) error {
	f.OpenedURLs = append(f.OpenedURLs, url)
	return nil
}

func (f *Fake) Restart() error {
	f.Restarted = true
	return nil
}

func (f *Fake) SaveTextFile(suggestedName, content string) (string, error) {
	f.SavedTexts = append(f.SavedTexts, SavedText{Name: suggestedName, Content: content})
	return f.SavePath, nil
}

func (f *Fake) OpenPath(path string) error {
	f.OpenedPaths = append(f.OpenedPaths, path)
	return nil
}

func (f *Fake) SyncSiteWindows(state SiteWindowState) error {
	f.SiteWindowStates = append(f.SiteWindowStates, state)
	return nil
}
