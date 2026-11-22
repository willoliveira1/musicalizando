package textnorm

import "testing"

func TestNormalize(t *testing.T) {
	cases := map[string]string{
		"  Legião   URBANA ": "legiao urbana",
		"Wonderwall":         "wonderwall",
		"":                   "",
		"Anna Júlia":         "anna julia",
		"Café Príncipe":      "cafe principe",
	}

	for in, want := range cases {
		if got := Normalize(in); got != want {
			t.Errorf("Normalize(%q) = %q, want %q", in, got, want)
		}
	}
}

// Alguns navegadores/IMEs entregam o acento como dois caracteres (a letra
// base + a marca combinante), em vez de um único caractere acentuado.
// Normalize precisa tratar as duas formas do mesmo jeito.
func TestNormalizeDecomposedAccents(t *testing.T) {
	decomposedArtist := "Legião Urbana" // "ã" como "a" + til combinante (U+0303)
	composedArtist := "Legião Urbana"    // "ã" como um único caractere

	got := Normalize(decomposedArtist)
	want := Normalize(composedArtist)
	if got != want {
		t.Fatalf("Normalize(decomposto) = %q, Normalize(composto) = %q, deveriam ser iguais", got, want)
	}
	if got != "legiao urbana" {
		t.Fatalf("Normalize(decomposto) = %q, want %q", got, "legiao urbana")
	}
}

func TestKey(t *testing.T) {
	cases := map[string]string{
		"E As Frases?":             "e as frases",
		"E As Frases":              "e as frases",
		"Admiravel Chip Novo":      "admiravel chip novo",
		"Admirável Chip Novo":      "admiravel chip novo",
		"blink-182":                "blink 182",
		"Blink 182":                "blink 182",
		"Blink-182":                "blink 182",
		"Adam's Song":              "adams song",
		"Adams Song":               "adams song",
		"Don’t Go Away":            "dont go away",
		"Dont Go Away":             "dont go away",
		"Charlie Brown Jr.":        "charlie brown jr",
		"Jorge & Mateus":           "jorge mateus",
		"Ventos do Norte (Terral)": "ventos do norte terral",
		"":                         "",
	}

	for in, want := range cases {
		if got := Key(in); got != want {
			t.Errorf("Key(%q) = %q, want %q", in, got, want)
		}
	}
}

// A chave junta grafias da mesma música — e só. Músicas diferentes do mesmo
// artista continuam diferentes, senão a correção das duplicadas apagaria
// repertório.
func TestKeyNaoJuntaMusicasDiferentes(t *testing.T) {
	diferentes := [][2]string{
		{"Neon Genesis Evangelion Ii", "The End Of Evangelion"},
		{"Cecilia", "Cecilia Ii"},
		{"Tarde Demais", "Tarde Demais Ii"},
		{"Can't Stop", "Can't Stop Solo"},
		{"Oi", "Oi Oi"},
	}

	for _, par := range diferentes {
		if Key(par[0]) == Key(par[1]) {
			t.Errorf("Key(%q) == Key(%q) = %q, deveriam ser diferentes", par[0], par[1], Key(par[0]))
		}
	}
}
