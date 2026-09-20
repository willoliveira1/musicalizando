// Package desktop dá acesso a recursos nativos do sistema operacional,
// abstraídos para que services e handlers possam ser testados sem o Wails.
package desktop

import "strings"

type Desktop interface {
	ChooseDirectory(title string) (string, error)               // "" se o usuário cancelar
	OpenURL(url string) error                                   // navegador padrão
	Restart() error                                             // reinicia o aplicativo
	SaveTextFile(suggestedName, content string) (string, error) // caminho salvo; "" se cancelar
	OpenPath(path string) error                                 // abre a pasta no Explorer
	SyncSiteWindows(state SiteWindowState) error                // janelas coladas dos sites que bloqueiam embutir
}

// WindowsText troca as quebras de linha por CRLF, sem duplicar as que já estão
// assim (o Bloco de Notas antigo só entende CRLF).
func WindowsText(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\n", "\r\n")
}
