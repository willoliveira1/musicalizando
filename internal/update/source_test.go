package update

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const releasesJSON = `[
  {"tag_name": "v1.16.0", "body": "## 1.16.0 — 2026-12-20\n\n- Nova", "draft": false, "prerelease": false,
   "published_at": "2026-12-20T10:00:00Z",
   "assets": [{"name": "musicalizando.exe", "browser_download_url": "URL/exe", "size": 123}]},
  {"tag_name": "v1.17.0", "draft": true, "assets": []},
  {"tag_name": "v1.18.0-beta", "assets": []},
  {"tag_name": "v1.19.0", "prerelease": true, "assets": []},
  {"tag_name": "nightly", "assets": []}
]`

func TestGitHubReleases(t *testing.T) {
	var userAgent, path string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		userAgent, path = r.Header.Get("User-Agent"), r.URL.Path
		w.Write([]byte(releasesJSON))
	}))
	defer srv.Close()

	src := NewGitHubSource(srv.URL, "Musicalizando/1.15.0")
	rels, err := src.Releases(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if userAgent != "Musicalizando/1.15.0" || path != "/repos/willoliveira1/musicalizando/releases" {
		t.Errorf("User-Agent = %q, path = %q", userAgent, path)
	}
	// Rascunho, pré-release e tags fora do formato ficam de fora.
	if len(rels) != 1 || rels[0].Version.String() != "1.16.0" {
		t.Fatalf("releases = %+v; want só a 1.16.0", rels)
	}
	if a := rels[0].Assets["musicalizando.exe"]; a.URL != "URL/exe" || a.Size != 123 {
		t.Errorf("asset = %+v", a)
	}
}

func TestGitHubErrors(t *testing.T) {
	cases := map[string]struct {
		handler http.HandlerFunc
		want    string
	}{
		"404":         {func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(404) }, "Nenhuma versão publicada"},
		"403 limite":  {func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(403) }, "limitou as consultas"},
		"500":         {func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(500) }, "respondeu com erro (500)"},
		"JSON ruim":   {func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("{")) }, "Resposta inesperada"},
		"HTML no 200": {func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("<html>")) }, "Resposta inesperada"},
	}
	for nome, c := range cases {
		t.Run(nome, func(t *testing.T) {
			srv := httptest.NewServer(c.handler)
			defer srv.Close()
			_, err := NewGitHubSource(srv.URL, "x").Releases(context.Background())
			var netErr *ErrNetwork
			if !errors.As(err, &netErr) || !strings.Contains(netErr.Message, c.want) {
				t.Fatalf("err = %v; want ErrNetwork com %q", err, c.want)
			}
		})
	}

	t.Run("sem rede", func(t *testing.T) {
		srv := httptest.NewServer(http.NotFoundHandler())
		url := srv.URL
		srv.Close() // ninguém atende mais
		_, err := NewGitHubSource(url, "x").Releases(context.Background())
		var netErr *ErrNetwork
		if !errors.As(err, &netErr) || !strings.Contains(netErr.Message, "Sem conexão") {
			t.Fatalf("err = %v", err)
		}
	})

	t.Run("demora demais", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			select {
			case <-r.Context().Done():
			case <-time.After(5 * time.Second):
			}
		}))
		defer srv.Close()
		ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
		defer cancel()
		inicio := time.Now()
		_, err := NewGitHubSource(srv.URL, "x").Releases(ctx)
		if err == nil || time.Since(inicio) > 3*time.Second {
			t.Fatalf("err = %v depois de %s", err, time.Since(inicio))
		}
	})
}

func TestGitHubFetchLimit(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Write(make([]byte, 1000))
	}))
	defer srv.Close()
	src := NewGitHubSource(srv.URL, "x")

	if data, err := src.Fetch(context.Background(), srv.URL+"/a", 1000); err != nil || len(data) != 1000 {
		t.Fatalf("no limite: %d bytes, err = %v", len(data), err)
	}
	if _, err := src.Fetch(context.Background(), srv.URL+"/a", 999); err == nil {
		t.Fatal("arquivo maior que o limite foi aceito")
	}
}
