// Package changelog lê as novidades de cada versão do app. O texto é o mesmo
// arquivo que fica no repositório — embutido no binário — para a lista não
// existir em dois lugares.
//
// O arquivo mora aqui, e não na raiz, porque o go:embed não enxerga fora do
// diretório do pacote; a raiz tem um CHANGELOG.md de uma linha apontando para
// este.
package changelog

import (
	_ "embed"
	"log/slog"
	"regexp"
	"strings"
)

//go:embed CHANGELOG.md
var markdown string

// Release são as novidades de uma versão.
type Release struct {
	Version string   `json:"version"`
	Date    string   `json:"date"`
	Changes []string `json:"changes"`
}

// Cabeçalho de versão: "## 1.4.1 — 2026-09-26" (com travessão ou hífen).
var headingRe = regexp.MustCompile(`^##\s+(\d+\.\d+\.\d+)\s*[—-]\s*(.+?)\s*$`)

// Releases devolve as versões do arquivo embutido, da mais nova para a mais
// antiga (a ordem em que estão escritas).
func Releases() []Release {
	return Parse(markdown)
}

// Parse lê o formato combinado na Etapa 20: um "## versão — data" por versão e
// itens começando com "- ". Texto fora desse formato é ignorado, para o app
// nunca quebrar por causa de uma linha mal escrita no arquivo.
func Parse(text string) []Release {
	releases := []Release{}
	atual := -1

	for _, linha := range strings.Split(text, "\n") {
		linha = strings.TrimRight(linha, "\r \t")

		if m := headingRe.FindStringSubmatch(linha); m != nil {
			releases = append(releases, Release{Version: m[1], Date: m[2], Changes: []string{}})
			atual = len(releases) - 1
			continue
		}

		// Outro cabeçalho (o título do arquivo, por exemplo) fecha a versão.
		if strings.HasPrefix(linha, "#") {
			if strings.HasPrefix(linha, "## ") {
				slog.Warn("changelog: cabeçalho de versão fora do formato", "linha", linha)
			}
			atual = -1
			continue
		}

		item, ok := strings.CutPrefix(strings.TrimSpace(linha), "- ")
		if !ok || atual < 0 {
			continue
		}
		if item = strings.TrimSpace(item); item != "" {
			releases[atual].Changes = append(releases[atual].Changes, item)
		}
	}

	return releases
}

// For devolve as novidades de uma versão, ou nil se ela não estiver no arquivo.
func For(version string) *Release {
	for _, r := range Releases() {
		if r.Version == version {
			return &r
		}
	}
	return nil
}
