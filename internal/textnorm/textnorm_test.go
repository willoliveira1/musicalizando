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
	composedArtist := "Legião Urbana"         // "ã" como um único caractere

	got := Normalize(decomposedArtist)
	want := Normalize(composedArtist)
	if got != want {
		t.Fatalf("Normalize(decomposto) = %q, Normalize(composto) = %q, deveriam ser iguais", got, want)
	}
	if got != "legiao urbana" {
		t.Fatalf("Normalize(decomposto) = %q, want %q", got, "legiao urbana")
	}
}
