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
