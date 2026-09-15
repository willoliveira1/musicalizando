package desktop

// Fake implementa Desktop para testes, sem depender do Wails.
type Fake struct {
	ChosenDir  string
	OpenedURLs []string
	Restarted  bool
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
