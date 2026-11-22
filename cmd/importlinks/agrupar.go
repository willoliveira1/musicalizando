package main

import (
	"strings"

	"agrega-musicas/internal/textnorm"
)

// entrada é uma linha do arquivo de importação: o link e, quando o arquivo
// traz, o nome e o artista já prontos (o repertório do Cifra Club dá os dois
// com a grafia certa, o que poupa uma ida a cada página).
type entrada struct {
	URL     string
	Titulo  string
	Artista string
}

// musica é um grupo de links da mesma música.
type musica struct {
	titulo  string
	artista string
	urls    []string
}

// chave é a identidade da música: título e artista sem acento, sem caixa e
// sem pontuação. Antes da Etapa 27 o agrupamento era só pelo título, o que
// juntaria as duas "Oi" (Lagum e Fabiano Cambota) e as duas "Tarde Demais"
// das listas de importação de agora.
func chave(titulo, artista string) string {
	return textnorm.Key(limparTitulo(titulo)) + "\x00" + textnorm.Key(artista)
}

// agrupar junta os links da mesma música, na ordem em que apareceram. Quando
// duas linhas da mesma música trazem textos diferentes, fica o título mais
// curto e o artista mais curto não vazio — que costumam ser os do Cifra Club,
// sem o instrumento e os adornos que o Songsterr põe.
func agrupar(entradas []entrada) []musica {
	var ordem []string
	porChave := map[string]*musica{}

	for _, e := range entradas {
		titulo := strings.TrimSpace(e.Titulo)
		artista := limparArtista(e.Artista)
		if titulo == "" {
			titulo = e.URL
		}

		k := chave(titulo, artista)
		m, existe := porChave[k]
		if !existe {
			porChave[k] = &musica{titulo: titulo, artista: artista, urls: []string{e.URL}}
			ordem = append(ordem, k)
			continue
		}

		m.urls = append(m.urls, e.URL)
		if m.artista == "" || (artista != "" && len(artista) < len(m.artista)) {
			m.artista = artista
		}
		if len(titulo) < len(m.titulo) {
			m.titulo = titulo
		}
	}

	musicas := make([]musica, 0, len(ordem))
	for _, k := range ordem {
		musicas = append(musicas, *porChave[k])
	}
	return musicas
}

// O Songsterr põe o instrumento no artista: "The Maine - Gtr. 2 - Overdriven
// Guitar". Fica só o que vem antes do primeiro travessão.
func limparArtista(artista string) string {
	limpo, _, _ := strings.Cut(strings.TrimSpace(artista), " - ")
	return strings.TrimSpace(limpo)
}

// Títulos do Songsterr trazem "Solo", "Bass" e afins no fim; para agrupar, o
// que importa é o nome da música.
func limparTitulo(titulo string) string {
	corte := strings.TrimSpace(titulo)
	for _, sufixo := range []string{" Solo", " Bass", " (Acoustic)", " Acoustic"} {
		corte = strings.TrimSuffix(corte, sufixo)
	}
	return corte
}
