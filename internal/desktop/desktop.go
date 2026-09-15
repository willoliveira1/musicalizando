// Package desktop dá acesso a recursos nativos do sistema operacional,
// abstraídos para que services e handlers possam ser testados sem o Wails.
package desktop

type Desktop interface {
	ChooseDirectory(title string) (string, error) // "" se o usuário cancelar
	OpenURL(url string) error                     // navegador padrão
	Restart() error                               // reinicia o aplicativo
}
