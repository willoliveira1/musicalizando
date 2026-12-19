package update

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"
)

// DefaultAPIBase é a API do GitHub; os testes e o test:app trocam por um
// servidor local (MUSICALIZANDO_UPDATE_URL).
const DefaultAPIBase = "https://api.github.com"

// Repository é onde as releases são publicadas (precisa ser público: a API
// não mostra releases de repositório privado sem token).
const Repository = "willoliveira1/musicalizando"

// Release é uma versão publicada.
type Release struct {
	Version     Version
	Notes       string // corpo da release: a seção da versão no CHANGELOG.md
	PublishedAt string
	Assets      map[string]Asset // pelo nome do arquivo
}

// Asset é um arquivo anexado à release.
type Asset struct {
	URL  string
	Size int64
}

// Source é de onde vêm as releases e os arquivos delas.
type Source interface {
	Releases(ctx context.Context) ([]Release, error)
	// Fetch baixa um arquivo, recusando o que passar de max bytes.
	Fetch(ctx context.Context, url string, max int64) ([]byte, error)
}

// StaticSource não tem release nenhuma: é o que o testserver usa, sem
// internet. Os testes de interface simulam as respostas com page.route.
type StaticSource struct{ Items []Release }

func (s StaticSource) Releases(context.Context) ([]Release, error) { return s.Items, nil }

func (s StaticSource) Fetch(context.Context, string, int64) ([]byte, error) {
	return nil, errors.New("sem arquivos")
}

// GitHubSource lê as releases pela API pública do GitHub.
type GitHubSource struct {
	Base      string // DefaultAPIBase, ou um servidor de teste
	Repo      string
	UserAgent string // a API recusa requisição sem User-Agent
	Client    *http.Client
}

func NewGitHubSource(base, userAgent string) *GitHubSource {
	if base == "" {
		base = DefaultAPIBase
	}
	return &GitHubSource{
		Base:      strings.TrimRight(base, "/"),
		Repo:      Repository,
		UserAgent: userAgent,
		Client:    &http.Client{},
	}
}

// ErrNetwork é falha de rede ou da API: a tela mostra a mensagem quando o
// usuário pediu a verificação, e fica quieta na verificação ao abrir.
type ErrNetwork struct{ Message string }

func (e *ErrNetwork) Error() string { return e.Message }

type ghRelease struct {
	TagName     string `json:"tag_name"`
	Body        string `json:"body"`
	Draft       bool   `json:"draft"`
	Prerelease  bool   `json:"prerelease"`
	PublishedAt string `json:"published_at"`
	Assets      []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
		Size int64  `json:"size"`
	} `json:"assets"`
}

func (g *GitHubSource) Releases(ctx context.Context) ([]Release, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	url := fmt.Sprintf("%s/repos/%s/releases?per_page=50", g.Base, g.Repo)
	body, err := g.get(ctx, url, 4<<20, "application/vnd.github+json")
	if err != nil {
		return nil, err
	}

	var raw []ghRelease
	if err := json.Unmarshal(body, &raw); err != nil {
		return nil, &ErrNetwork{"Resposta inesperada do GitHub."}
	}

	var out []Release
	for _, r := range raw {
		if r.Draft || r.Prerelease {
			continue
		}
		v, err := ParseVersion(r.TagName)
		if err != nil {
			slog.Warn("update: tag fora do formato ignorada", "tag", r.TagName)
			continue
		}
		rel := Release{Version: v, Notes: r.Body, PublishedAt: r.PublishedAt, Assets: map[string]Asset{}}
		for _, a := range r.Assets {
			rel.Assets[a.Name] = Asset{URL: a.URL, Size: a.Size}
		}
		out = append(out, rel)
	}
	return out, nil
}

func (g *GitHubSource) Fetch(ctx context.Context, url string, max int64) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	return g.get(ctx, url, max, "application/octet-stream")
}

func (g *GitHubSource) get(ctx context.Context, url string, max int64, accept string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", g.UserAgent)
	req.Header.Set("Accept", accept)

	res, err := g.Client.Do(req)
	if err != nil {
		slog.Warn("update: falha de rede", "url", url, "error", err)
		return nil, &ErrNetwork{"Sem conexão com o GitHub. Confira a internet e tente de novo."}
	}
	defer res.Body.Close()

	switch {
	case res.StatusCode == http.StatusNotFound:
		slog.Warn("update: não encontrado", "url", url)
		return nil, &ErrNetwork{"Nenhuma versão publicada encontrada no GitHub."}
	case res.StatusCode == http.StatusForbidden || res.StatusCode == http.StatusTooManyRequests:
		slog.Warn("update: limite da API", "url", url, "status", res.StatusCode)
		return nil, &ErrNetwork{"O GitHub limitou as consultas por agora. Tente de novo mais tarde."}
	case res.StatusCode != http.StatusOK:
		slog.Warn("update: resposta inesperada", "url", url, "status", res.StatusCode)
		return nil, &ErrNetwork{fmt.Sprintf("O GitHub respondeu com erro (%d). Tente de novo mais tarde.", res.StatusCode)}
	}

	data, err := io.ReadAll(io.LimitReader(res.Body, max+1))
	if err != nil {
		return nil, &ErrNetwork{"O download foi interrompido. Tente de novo."}
	}
	if int64(len(data)) > max {
		return nil, fmt.Errorf("arquivo maior que o esperado (%d bytes)", max)
	}
	return data, nil
}
