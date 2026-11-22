// Package linkinfo detecta o site de um link de música e tenta descobrir
// automaticamente o nome e o artista a partir da URL (e, quando possível,
// do título da página).
package linkinfo

import (
	"net/url"
	"strings"
)

// DetectProvider identifica o site pelo host da URL (ignorando "www." e "m.").
// URLs que não puderem ser interpretadas ou hosts desconhecidos retornam "other".
func DetectProvider(rawURL string) string {
	u, err := url.Parse(rawURL)
	if err != nil {
		return "other"
	}

	host := strings.ToLower(u.Hostname())
	host = strings.TrimPrefix(host, "www.")
	host = strings.TrimPrefix(host, "m.")

	switch {
	case strings.HasSuffix(host, "cifraclub.com.br"), strings.HasSuffix(host, "cifraclub.com"):
		return "cifraclub"
	case strings.HasSuffix(host, "songsterr.com"):
		return "songsterr"
	case strings.HasSuffix(host, "ultimate-guitar.com"):
		return "ultimateguitar"
	case strings.HasSuffix(host, "youtube.com"), strings.HasSuffix(host, "youtu.be"):
		return "youtube"
	default:
		return "other"
	}
}

// noiseParams são parâmetros que mudam como a página é exibida, não que
// página é. Dois links que só diferem neles apontam para a mesma cifra —
// é o caso de ".../contramao/?columns=true" e ".../contramao/", que antes
// da Etapa 27 entravam como duas músicas.
var noiseParams = map[string]bool{
	// Cifra Club: colunas, tom, capotraste, afinação e o repertório de onde
	// o link foi copiado.
	"columns": true, "key": true, "keyShape": true, "capo": true,
	"tuning": true, "songbookId": true,
	// Rastreamento, de qualquer site.
	"utm_source": true, "utm_medium": true, "utm_campaign": true,
	"utm_term": true, "utm_content": true, "gclid": true, "fbclid": true,
}

// CanonicalKey devolve a identidade de um link: o mesmo texto para dois
// endereços que abrem a mesma página. Tira "www."/"m.", a âncora, a barra
// final e os parâmetros de exibição — e **mantém** os demais, porque em
// "youtube.com/watch?v=..." é o parâmetro que diz qual é o vídeo.
//
// URL que não dá para interpretar devolve o texto original sem espaços: ela
// continua comparável consigo mesma.
func CanonicalKey(rawURL string) string {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || u.Host == "" {
		return strings.TrimSpace(rawURL)
	}

	host := strings.ToLower(u.Hostname())
	host = strings.TrimPrefix(host, "www.")
	host = strings.TrimPrefix(host, "m.")

	path := strings.TrimSuffix(u.Path, "/")

	query := u.Query()
	for name := range query {
		if noiseParams[name] {
			query.Del(name)
		}
	}

	key := host + strings.ToLower(path)
	if encoded := query.Encode(); encoded != "" {
		key += "?" + encoded
	}
	return key
}
