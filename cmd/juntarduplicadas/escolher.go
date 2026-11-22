package main

import (
	"strings"
	"unicode"

	"agrega-musicas/internal/songs"
	"agrega-musicas/internal/textnorm"
)

// acentos conta as letras acentuadas de um texto — a informação que a outra
// grafia da mesma palavra perdeu.
func acentos(texto string) int {
	n := 0
	for _, r := range texto {
		if !unicode.IsLetter(r) {
			continue
		}
		// Normalize tira o acento; se o que sobra é diferente da própria
		// letra em minúscula, havia acento ali.
		if textnorm.Normalize(string(r)) != strings.ToLower(string(r)) {
			n++
		}
	}
	return n
}

// palavrasComMaiuscula conta as palavras que começam com maiúscula.
//
// Serve de desempate porque as grafias feias do repertório vieram do endereço
// da página (linkinfo.slugToTitle), que capitaliza **toda** palavra:
// "bella-e-o-olmo-da-bruxa" virou "Bella E O Olmo Da Bruxa". Quem digitou à
// mão escreveu "Bella e o Olmo da Bruxa" — menos maiúsculas, e é essa que
// deve ficar.
func palavrasComMaiuscula(texto string) int {
	n := 0
	for _, palavra := range strings.Fields(texto) {
		for _, r := range palavra {
			if unicode.IsLetter(r) {
				if unicode.IsUpper(r) {
					n++
				}
				break
			}
		}
	}
	return n
}

// melhorQue diz se a grafia a deve ficar no lugar da b: mais acentos primeiro,
// menos maiúsculas depois. Empate nos dois devolve false — quem chama mantém
// a mais antiga.
func melhorQue(a, b string) bool {
	if acentos(a) != acentos(b) {
		return acentos(a) > acentos(b)
	}
	return palavrasComMaiuscula(a) < palavrasComMaiuscula(b)
}

// melhorGrafia escolhe entre grafias do mesmo texto, na ordem em que foram
// cadastradas (a primeira ganha os empates).
func melhorGrafia(opcoes []string) string {
	if len(opcoes) == 0 {
		return ""
	}
	melhor := opcoes[0]
	for _, opcao := range opcoes[1:] {
		if melhorQue(opcao, melhor) {
			melhor = opcao
		}
	}
	return melhor
}

// statusMaisAvancado devolve o status mais adiantado no aprendizado: juntar
// uma música "aprendida" com a mesma "sem status" não pode fazer o usuário
// perder o que já aprendeu.
func statusMaisAvancado(opcoes []string) string {
	melhor := songs.StatusNone
	for _, opcao := range opcoes {
		if posicao(opcao) > posicao(melhor) {
			melhor = opcao
		}
	}
	return melhor
}

func posicao(status string) int {
	for i, s := range songs.StatusOrder {
		if s == status {
			return i
		}
	}
	return -1
}

// juntarNotas empilha as anotações das músicas que viraram uma só, sem repetir
// e sem as vazias.
func juntarNotas(opcoes []string) string {
	var guardadas []string
	vistas := map[string]bool{}
	for _, nota := range opcoes {
		nota = strings.TrimSpace(nota)
		if nota == "" || vistas[nota] {
			continue
		}
		vistas[nota] = true
		guardadas = append(guardadas, nota)
	}
	return strings.Join(guardadas, "\n\n")
}
