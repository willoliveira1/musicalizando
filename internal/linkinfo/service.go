package linkinfo

import (
	"context"
	"encoding/json"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"agrega-musicas/internal/apperr"
)

const (
	maxBodyBytes = 512 * 1024
	userAgent    = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)

// Info é o resultado do preenchimento automático: campos vazios quando não
// foi possível descobrir.
type Info struct {
	Provider string `json:"provider"`
	Title    string `json:"title"`
	Artist   string `json:"artist"`
}

// Service busca informações de músicas a partir de um link. client e
// youtubeOEmbedURL são injetáveis para testes com httptest.
type Service struct {
	client           *http.Client
	youtubeOEmbedURL string
}

func NewService() *Service {
	return &Service{
		client:           &http.Client{Timeout: 5 * time.Second},
		youtubeOEmbedURL: "https://www.youtube.com/oembed",
	}
}

// FetchInfo nunca retorna erro por falha de rede: devolve o que foi possível
// descobrir só pela URL. Só retorna erro quando a URL em si é inválida.
func (s *Service) FetchInfo(ctx context.Context, rawURL string) (Info, error) {
	u, err := url.Parse(rawURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return Info{}, apperr.BadRequest("URL inválida")
	}

	info := Info{Provider: DetectProvider(rawURL)}

	switch info.Provider {
	case "cifraclub":
		info = s.cifraClub(ctx, u, info)
	case "songsterr":
		info = s.songsterr(ctx, u, info)
	case "ultimateguitar":
		info = ultimateGuitar(u, info)
	case "youtube":
		info = s.youtube(ctx, rawURL, info)
	}

	return info, nil
}

func pathSegments(u *url.URL) []string {
	var segs []string
	for _, p := range strings.Split(u.Path, "/") {
		if p != "" {
			segs = append(segs, p)
		}
	}
	return segs
}

// slugToTitle troca "-" por espaço e deixa a primeira letra de cada palavra
// maiúscula: slugToTitle("legiao-urbana") == "Legiao Urbana".
func slugToTitle(slug string) string {
	words := strings.Split(slug, "-")
	for i, w := range words {
		if w == "" {
			continue
		}
		r := []rune(w)
		r[0] = unicode.ToUpper(r[0])
		words[i] = string(r)
	}
	return strings.Join(words, " ")
}

var titleTagRe = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)

// fetchTitle lê no máximo maxBodyBytes do corpo e devolve o conteúdo de
// <title>, já sem entidades HTML. ok=false em qualquer falha (rede, status,
// timeout, tag ausente) — nunca um erro.
func (s *Service) fetchTitle(ctx context.Context, pageURL string) (string, bool) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, pageURL, nil)
	if err != nil {
		return "", false
	}
	req.Header.Set("User-Agent", userAgent)

	resp, err := s.client.Do(req)
	if err != nil {
		return "", false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", false
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes))
	if err != nil {
		return "", false
	}

	m := titleTagRe.FindSubmatch(body)
	if m == nil {
		return "", false
	}
	return strings.TrimSpace(html.UnescapeString(string(m[1]))), true
}

// --- Cifra Club ---------------------------------------------------------

var cifraClubTitleRe = regexp.MustCompile(`(?i)^(.+?)\s*-\s*(.+?)\s*-\s*Cifra Club\s*$`)

func parseCifraClubTitle(title string) (songTitle, artist string, ok bool) {
	m := cifraClubTitleRe.FindStringSubmatch(title)
	if m == nil {
		return "", "", false
	}
	return strings.TrimSpace(m[1]), strings.TrimSpace(m[2]), true
}

func (s *Service) cifraClub(ctx context.Context, u *url.URL, info Info) Info {
	segs := pathSegments(u)
	if len(segs) >= 2 {
		info.Artist = slugToTitle(segs[0])
		info.Title = slugToTitle(segs[1])
	}

	if title, ok := s.fetchTitle(ctx, u.String()); ok {
		if t, a, ok := parseCifraClubTitle(title); ok {
			info.Title = t
			info.Artist = a
		}
	}
	return info
}

// --- Songsterr -----------------------------------------------------------

var songsterrTitleRe = regexp.MustCompile(`(?i)^(.+?)\s+(?:Tab|Chords)\s+by\s+(.+?)\s*\|`)

func parseSongsterrTitle(title string) (songTitle, artist string, ok bool) {
	m := songsterrTitleRe.FindStringSubmatch(title)
	if m == nil {
		return "", "", false
	}
	return strings.TrimSpace(m[1]), strings.TrimSpace(m[2]), true
}

func (s *Service) songsterr(ctx context.Context, u *url.URL, info Info) Info {
	segs := pathSegments(u)
	if len(segs) > 0 {
		last := segs[len(segs)-1]
		if idx := strings.Index(last, "-tab-s"); idx >= 0 {
			info.Title = slugToTitle(last[:idx])
		}
	}

	if title, ok := s.fetchTitle(ctx, u.String()); ok {
		if t, a, ok := parseSongsterrTitle(title); ok {
			info.Title = t
			info.Artist = a
		}
	}
	return info
}

// --- Ultimate Guitar (sem requisição: o site bloqueia robôs) -------------

var (
	ugTrailingIDRe = regexp.MustCompile(`-\d+$`)
	ugSuffixes     = []string{"chords", "tabs", "tab", "bass", "ukulele", "guitar-pro", "power", "drums", "video", "official"}
)

func ultimateGuitar(u *url.URL, info Info) Info {
	segs := pathSegments(u)

	tabIdx := -1
	for i, seg := range segs {
		if seg == "tab" {
			tabIdx = i
			break
		}
	}
	if tabIdx < 0 || tabIdx+2 >= len(segs) {
		return info
	}

	info.Artist = slugToTitle(segs[tabIdx+1])

	songSlug := ugTrailingIDRe.ReplaceAllString(segs[tabIdx+2], "")
	for _, suf := range ugSuffixes {
		if strings.HasSuffix(songSlug, "-"+suf) {
			songSlug = strings.TrimSuffix(songSlug, "-"+suf)
			break
		}
	}
	info.Title = slugToTitle(songSlug)
	return info
}

// --- YouTube ---------------------------------------------------------------

type oembedResponse struct {
	Title      string `json:"title"`
	AuthorName string `json:"author_name"`
}

func (s *Service) youtube(ctx context.Context, rawURL string, info Info) Info {
	reqURL := s.youtubeOEmbedURL + "?format=json&url=" + url.QueryEscape(rawURL)

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, reqURL, nil)
	if err != nil {
		return info
	}
	req.Header.Set("User-Agent", userAgent)

	resp, err := s.client.Do(req)
	if err != nil {
		return info
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return info
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes))
	if err != nil {
		return info
	}

	var data oembedResponse
	if err := json.Unmarshal(body, &data); err != nil {
		return info
	}
	info.Title = data.Title
	return info
}
