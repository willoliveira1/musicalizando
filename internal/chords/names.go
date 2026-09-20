package chords

import (
	"regexp"
	"strings"
)

// DisplayName monta o nome do acorde: "C", "Cm", "C7", "C/E", "Cm/B".
func DisplayName(root, suffix string) string {
	switch suffix {
	case "major":
		return root
	case "minor":
		return root + "m"
	default:
		return root + suffix
	}
}

// SuffixLabel é o rótulo do tipo na tela.
func SuffixLabel(suffix string) string {
	switch suffix {
	case "major":
		return "maior"
	case "minor":
		return "menor"
	default:
		return suffix
	}
}

var queryPattern = regexp.MustCompile(`(?i)^\s*([a-g])([#b]?)(.*)$`)

// O dicionário usa sempre sustenidos (escolha do usuário): o chords-db traz Eb,
// Ab e Bb como tônicas, e /Bb como sufixo de baixo invertido.
var sharpSpelling = map[string]string{
	"Db": "C#", "Eb": "D#", "Gb": "F#", "Ab": "G#", "Bb": "A#",
	"Cb": "B", "Fb": "E", "E#": "F", "B#": "C",
}

// SharpRoot devolve a nota com sustenido: "Eb" → "D#".
func SharpRoot(root string) string {
	if sharp, ok := sharpSpelling[root]; ok {
		return sharp
	}
	return root
}

// SharpSuffix faz o mesmo no baixo dos acordes invertidos: "/Bb" → "/A#".
func SharpSuffix(suffix string) string {
	for _, prefix := range []string{"m/", "/"} {
		if bass, ok := strings.CutPrefix(suffix, prefix); ok {
			return prefix + SharpRoot(bass)
		}
	}
	return suffix
}

var flatToSharpInBass = strings.NewReplacer(
	"/db", "/c#", "/eb", "/d#", "/gb", "/f#", "/ab", "/g#", "/bb", "/a#",
)

// ParseQuery transforma a busca num prefixo de search_name, trocando as notas
// bemóis pela grafia com sustenido: "db7" → "c#7", "Bbm" → "a#m", "C/Bb" → "c/a#".
func ParseQuery(q string) string {
	m := queryPattern.FindStringSubmatch(q)
	if m == nil {
		return flatToSharpInBass.Replace(strings.ToLower(strings.TrimSpace(q)))
	}
	root := SharpRoot(strings.ToUpper(m[1]) + strings.ToLower(m[2]))
	return flatToSharpInBass.Replace(strings.ToLower(root + m[3]))
}
