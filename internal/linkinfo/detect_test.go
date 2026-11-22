package linkinfo

import "testing"

func TestDetectProvider(t *testing.T) {
	cases := []struct {
		url  string
		want string
	}{
		{"https://www.cifraclub.com.br/oasis/wonderwall/", "cifraclub"},
		{"https://cifraclub.com.br/oasis/wonderwall/", "cifraclub"},
		{"https://m.cifraclub.com.br/oasis/wonderwall/", "cifraclub"},
		{"https://www.songsterr.com/a/wsa/oasis-wonderwall-tab-s2", "songsterr"},
		{"https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144", "ultimateguitar"},
		{"https://www.youtube.com/watch?v=6hzrDeceEKc", "youtube"},
		{"https://youtu.be/6hzrDeceEKc", "youtube"},
		{"https://m.youtube.com/watch?v=6hzrDeceEKc", "youtube"},
		{"https://example.com/foo", "other"},
		{"not a url", "other"},
	}

	for _, c := range cases {
		if got := DetectProvider(c.url); got != c.want {
			t.Errorf("DetectProvider(%q) = %q, want %q", c.url, got, c.want)
		}
	}
}

func TestCanonicalKey(t *testing.T) {
	// Cada grupo são endereços que abrem a mesma página.
	grupos := [][]string{
		{
			"https://www.cifraclub.com.br/gustavo-mioto/contramao/",
			"https://www.cifraclub.com.br/gustavo-mioto/contramao",
			"https://cifraclub.com.br/gustavo-mioto/contramao/",
			"https://m.cifraclub.com.br/gustavo-mioto/contramao/",
			"https://www.cifraclub.com.br/gustavo-mioto/contramao/?columns=true",
			"https://www.cifraclub.com.br/gustavo-mioto/contramao/?columns=true#columns=true",
			"https://www.cifraclub.com.br/gustavo-mioto/contramao/?key=A&tuning=default&songbookId=12345678",
		},
		{
			"https://www.youtube.com/watch?v=abc123",
			"https://youtube.com/watch?v=abc123#t=10",
			"https://www.youtube.com/watch?v=abc123&utm_source=x",
		},
	}

	for _, grupo := range grupos {
		want := CanonicalKey(grupo[0])
		for _, url := range grupo[1:] {
			if got := CanonicalKey(url); got != want {
				t.Errorf("CanonicalKey(%q) = %q, want %q", url, got, want)
			}
		}
	}
}

// O parâmetro que diz qual é o vídeo não pode ser tratado como ruído: sem
// ele, todo link do YouTube viraria a mesma música.
func TestCanonicalKeySeparaPaginasDiferentes(t *testing.T) {
	diferentes := [][2]string{
		{"https://www.youtube.com/watch?v=abc123", "https://www.youtube.com/watch?v=xyz789"},
		{
			"https://www.cifraclub.com.br/artista-um/cancao-um/wgzhm.html",
			"https://www.cifraclub.com.br/artista-um/cancao-um/whpgp.html",
		},
		{
			"https://www.cifraclub.com.br/artista-dois/cancao-dois/",
			"https://www.cifraclub.com.br/artista-dois/cancao-tres/",
		},
	}

	for _, par := range diferentes {
		if CanonicalKey(par[0]) == CanonicalKey(par[1]) {
			t.Errorf("CanonicalKey(%q) == CanonicalKey(%q), deveriam ser diferentes", par[0], par[1])
		}
	}
}

func TestTitleFromSlug(t *testing.T) {
	cases := map[string]string{
		// O caso que motivou: o Chordify fica atrás do Cloudflare e o endereço
		// é tudo o que dá para ler.
		"https://chordify.net/chords/play-the-fool-future-mondays-topic": "Play The Fool Future Mondays",
		"https://chordify.net/chords/wonderwall-oasis":                   "Wonderwall Oasis",
		// Sem nada aproveitável no fim do endereço.
		"https://tabs.ultimate-guitar.com/tab/6077507": "",
		"https://chordify.net/":                        "",
		"https://exemplo.com/index.html":               "",
		"não é url":                                    "",
	}

	for in, want := range cases {
		if got := TitleFromSlug(in); got != want {
			t.Errorf("TitleFromSlug(%q) = %q, want %q", in, got, want)
		}
	}
}
