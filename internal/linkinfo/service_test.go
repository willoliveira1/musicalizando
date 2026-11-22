package linkinfo

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"testing"
	"time"
)

func TestSlugToTitle(t *testing.T) {
	cases := map[string]string{
		"legiao-urbana": "Legiao Urbana",
		"wonderwall":    "Wonderwall",
		"anna-julia":    "Anna Julia",
	}
	for slug, want := range cases {
		if got := slugToTitle(slug); got != want {
			t.Errorf("slugToTitle(%q) = %q, want %q", slug, got, want)
		}
	}
}

func TestUltimateGuitar(t *testing.T) {
	cases := []struct {
		rawURL     string
		wantArtist string
		wantTitle  string
	}{
		{
			"https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144",
			"Oasis", "Wonderwall",
		},
		{
			"https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-guitar-pro-225034",
			"Oasis", "Wonderwall",
		},
		{
			"https://tabs.ultimate-guitar.com/tab/legiao-urbana/tempo-perdido-tabs-12345",
			"Legiao Urbana", "Tempo Perdido",
		},
	}

	for _, c := range cases {
		u, err := url.Parse(c.rawURL)
		if err != nil {
			t.Fatalf("url.Parse: %v", err)
		}
		info := NewService().ultimateGuitar(context.Background(), u, Info{Provider: "ultimateguitar"})
		if info.Artist != c.wantArtist || info.Title != c.wantTitle {
			t.Errorf("ultimateGuitar(%q) = {%q, %q}, want {%q, %q}",
				c.rawURL, info.Artist, info.Title, c.wantArtist, c.wantTitle)
		}
	}
}

func TestParseCifraClubTitleFixture(t *testing.T) {
	body, err := os.ReadFile("testdata/cifraclub.html")
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	m := titleTagRe.FindSubmatch(body)
	if m == nil {
		t.Fatalf("tag <title> não encontrada na fixture")
	}
	title, artist, ok := parseCifraClubTitle(string(m[1]))
	if !ok {
		t.Fatalf("parseCifraClubTitle não reconheceu o título da fixture")
	}
	if title != "Wonderwall" || artist != "Oasis" {
		t.Fatalf("got title=%q artist=%q, want title=Wonderwall artist=Oasis", title, artist)
	}
}

func TestParseSongsterrTitleFixture(t *testing.T) {
	body, err := os.ReadFile("testdata/songsterr.html")
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	m := titleTagRe.FindSubmatch(body)
	if m == nil {
		t.Fatalf("tag <title> não encontrada na fixture")
	}
	title, artist, ok := parseSongsterrTitle(string(m[1]))
	if !ok {
		t.Fatalf("parseSongsterrTitle não reconheceu o título da fixture")
	}
	if title != "Wonderwall" || artist != "Oasis" {
		t.Fatalf("got title=%q artist=%q, want title=Wonderwall artist=Oasis", title, artist)
	}
}

func TestFetchInfoInvalidURL(t *testing.T) {
	svc := NewService()
	_, err := svc.FetchInfo(context.Background(), "ftp://x")
	if err == nil {
		t.Fatalf("esperava erro para URL inválida")
	}
}

func TestFetchInfoCifraClubUsesFixtureServer(t *testing.T) {
	body, err := os.ReadFile("testdata/cifraclub.html")
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write(body)
	}))
	defer server.Close()

	svc := &Service{client: server.Client()}
	info, err := svc.FetchInfo(context.Background(), server.URL+"/oasis/wonderwall/")
	if err != nil {
		t.Fatalf("FetchInfo: %v", err)
	}
	if info.Provider != "other" {
		t.Fatalf("provider = %q, want other (host não é cifraclub)", info.Provider)
	}

	// Testa diretamente o parser da página servida pelo fixture server via cifraClub().
	u, _ := url.Parse(server.URL + "/oasis/wonderwall/")
	got := svc.cifraClub(context.Background(), u, Info{Provider: "cifraclub"})
	if got.Title != "Wonderwall" || got.Artist != "Oasis" {
		t.Fatalf("cifraClub() = %+v, want title=Wonderwall artist=Oasis", got)
	}
}

func TestFetchInfoYouTube(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("url") == "" {
			t.Errorf("esperava o parâmetro url na requisição oEmbed")
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{
			"title":       "Oasis - Wonderwall (Official Video)",
			"author_name": "Oasis",
		})
	}))
	defer server.Close()

	svc := &Service{client: server.Client(), youtubeOEmbedURL: server.URL}
	info, err := svc.FetchInfo(context.Background(), "https://www.youtube.com/watch?v=6hzrDeceEKc")
	if err != nil {
		t.Fatalf("FetchInfo: %v", err)
	}
	if info.Provider != "youtube" {
		t.Fatalf("provider = %q, want youtube", info.Provider)
	}
	if info.Title != "Oasis - Wonderwall (Official Video)" {
		t.Fatalf("title = %q", info.Title)
	}
	if info.Artist != "" {
		t.Fatalf("artist = %q, want vazio", info.Artist)
	}
}

func TestFetchInfoTimeoutFallsBackToSlug(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(200 * time.Millisecond)
		w.Write([]byte("<html><title>não deveria chegar aqui</title></html>"))
	}))
	defer server.Close()

	svc := &Service{client: &http.Client{Timeout: 20 * time.Millisecond}}
	u, _ := url.Parse(server.URL + "/oasis/wonderwall/")

	info, err := svc.FetchInfo(context.Background(), u.String())
	if err != nil {
		t.Fatalf("FetchInfo não deveria retornar erro em timeout: %v", err)
	}
	_ = info // provider será "other" pois o host de teste não é cifraclub.com.br

	got := svc.cifraClub(context.Background(), u, Info{Provider: "cifraclub"})
	if got.Title != "Wonderwall" || got.Artist != "Oasis" {
		t.Fatalf("esperava fallback pro slug: got %+v", got)
	}
}

// O endereço que o Ultimate Guitar copia hoje não tem nome nenhum
// ("/tab/6077507"): o nome e o artista só existem no título da página.
func TestParseUltimateGuitarTitle(t *testing.T) {
	cases := []struct {
		title      string
		wantTitle  string
		wantArtist string
		wantOK     bool
	}{
		{"INÍCIO DO FIM CHORDS by Banda Exemplo @ Ultimate-Guitar.Com", "Início Do Fim", "Banda Exemplo", true},
		{"WONDERWALL TABS by Oasis @ Ultimate-Guitar.Com", "Wonderwall", "Oasis", true},
		{"ADAM'S SONG BASS TAB by blink-182 @ Ultimate-Guitar.Com", "Adam's Song", "blink-182", true},
		{"ONE GUITAR PRO TAB by Metallica @ Ultimate-Guitar.Com", "One", "Metallica", true},
		// Nome que o artista escreve em caixa alta de propósito continua como está.
		{"Birds Of A Feather CHORDS by Billie Eilish @ Ultimate-Guitar.Com", "Birds Of A Feather", "Billie Eilish", true},
		// Título que não é de página de tablatura.
		{"Ultimate Guitar | Official Tabs and Chords", "", "", false},
		{"", "", "", false},
	}

	for _, c := range cases {
		gotTitle, gotArtist, ok := parseUltimateGuitarTitle(c.title)
		if ok != c.wantOK || gotTitle != c.wantTitle || gotArtist != c.wantArtist {
			t.Errorf("parseUltimateGuitarTitle(%q) = {%q, %q, %v}, want {%q, %q, %v}",
				c.title, gotTitle, gotArtist, ok, c.wantTitle, c.wantArtist, c.wantOK)
		}
	}
}

// Sem nome no endereço, o serviço busca o título da página.
func TestUltimateGuitarSemSlugUsaOTituloDaPagina(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte("<html><head><title>IN&Iacute;CIO DO FIM CHORDS by Banda Exemplo @ Ultimate-Guitar.Com</title></head></html>"))
	}))
	defer srv.Close()

	u, err := url.Parse(srv.URL + "/tab/6077507")
	if err != nil {
		t.Fatalf("url.Parse: %v", err)
	}
	info := NewService().ultimateGuitar(context.Background(), u, Info{Provider: "ultimateguitar"})
	if info.Title != "Início Do Fim" || info.Artist != "Banda Exemplo" {
		t.Fatalf("info = {%q, %q}, want {%q, %q}", info.Title, info.Artist, "Início Do Fim", "Banda Exemplo")
	}
}
