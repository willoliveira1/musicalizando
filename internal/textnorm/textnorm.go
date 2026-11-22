// Package textnorm normaliza texto para busca: minúsculas, sem acentos e
// com espaços colapsados.
package textnorm

import (
	"strings"
	"unicode"
)

var accentReplacer = strings.NewReplacer(
	"á", "a", "à", "a", "â", "a", "ã", "a", "ä", "a",
	"é", "e", "è", "e", "ê", "e", "ë", "e",
	"í", "i", "ì", "i", "î", "i", "ï", "i",
	"ó", "o", "ò", "o", "ô", "o", "õ", "o", "ö", "o",
	"ú", "u", "ù", "u", "û", "u", "ü", "u",
	"ç", "c",
	"ñ", "n",
)

// Normalize deixa s em minúsculas, sem acentos e com espaços colapsados
// (útil para comparar e buscar texto sem depender de acentuação).
//
// Trata tanto acentos "compostos" (ã como um único caractere, cobertos por
// accentReplacer) quanto "decompostos" (a + til combinante como dois
// caracteres separados — forma que o texto digitado no navegador às vezes
// usa): depois do replacer, remove qualquer marca de acentuação combinante
// (categoria Unicode Mn) que tenha sobrado.
func Normalize(s string) string {
	lower := accentReplacer.Replace(strings.ToLower(s))
	stripped := strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return r
	}, lower)
	return strings.Join(strings.Fields(stripped), " ")
}

// Apóstrofos somem em vez de virar espaço: quem escreve "Cant Stop" está
// escrevendo "Can't Stop", e com espaço no lugar ("can t stop") as duas
// grafias não se encontrariam.
var apostrophes = strings.NewReplacer("'", "", "’", "", "ʼ", "", "`", "", "´", "")

// Key é a chave de identidade de um texto: a Normalize, com os apóstrofos
// fora e qualquer outra pontuação virando espaço. É o que decide se duas
// músicas são a mesma ("E As Frases?" e "E As Frases", "Can't Stop" e "Cant
// Stop") e se dois artistas são o mesmo ("blink-182", "Blink 182" e
// "Blink-182").
//
// Normalize continua sendo a busca e não muda: ela alimenta a coluna
// search_text de todas as músicas, que teria de ser reescrita.
func Key(s string) string {
	normalized := apostrophes.Replace(Normalize(s))
	mapped := strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return r
		}
		return ' '
	}, normalized)
	return strings.Join(strings.Fields(mapped), " ")
}
