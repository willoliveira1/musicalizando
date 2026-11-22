// Package linkinfo detecta o site de um link de música e tenta descobrir
// automaticamente o nome e o artista a partir da URL (e, quando possível,
// do título da página).
package linkinfo

import (
	"net/url"
	"regexp"
	"strings"
	"unicode"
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

// slugLike diz se o texto parece um "slug" de endereço: letras, números e
// hífens, com pelo menos duas palavras. "play-the-fool-future-mondays-topic"
// passa; "6077507" e "index.html" não.
var slugLike = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)+$`)

// TitleFromSlug tira um nome legível do fim do endereço, para o caso em que o
// site não deixa ninguém ler a página dele — é o do Chordify, que fica atrás
// de uma verificação do Cloudflare (Etapa 29). Devolve "" quando o endereço
// não tem nada aproveitável.
//
// Não é o nome certo: no Chordify o endereço junta música e artista sem
// separador ("play-the-fool-future-mondays-topic"), e não há como saber onde
// um acaba e o outro começa. Mas é melhor do que gravar a URL no lugar do
// nome, que era o que a importação em lote fazia.
func TitleFromSlug(rawURL string) string {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return ""
	}

	var slug string
	for _, seg := range strings.Split(u.Path, "/") {
		if seg != "" {
			slug = strings.ToLower(seg)
		}
	}
	// "-topic" é sobra do canal automático do YouTube, de onde o Chordify tira
	// o endereço; não é parte do nome de nada.
	slug = strings.TrimSuffix(slug, "-topic")
	if !slugLike.MatchString(slug) {
		return ""
	}

	palavras := strings.Split(slug, "-")
	for i, p := range palavras {
		r := []rune(p)
		r[0] = unicode.ToUpper(r[0])
		palavras[i] = string(r)
	}
	return strings.Join(palavras, " ")
}
