package main

import "testing"

func TestAgruparJuntaAMesmaMusica(t *testing.T) {
	musicas := agrupar([]entrada{
		{URL: "https://www.cifraclub.com.br/pitty/admiravel-chip-novo/", Titulo: "Admirável Chip Novo", Artista: "Pitty"},
		{URL: "https://www.songsterr.com/a/wsa/pitty-admiravel-chip-novo-tab-s1", Titulo: "Admiravel Chip Novo", Artista: "Pitty - Gtr. 2 - Overdriven Guitar"},
	})

	if len(musicas) != 1 {
		t.Fatalf("%d músicas, want 1: %+v", len(musicas), musicas)
	}
	if len(musicas[0].urls) != 2 {
		t.Errorf("%d links, want 2", len(musicas[0].urls))
	}
	if musicas[0].artista != "Pitty" {
		t.Errorf("artista = %q, want %q (o instrumento do Songsterr sai)", musicas[0].artista, "Pitty")
	}
}

// Agrupar só pelo título juntaria estas, que são de artistas diferentes.
func TestAgruparSeparaMesmoTituloDeArtistasDiferentes(t *testing.T) {
	musicas := agrupar([]entrada{
		{URL: "https://www.cifraclub.com.br/lagum/oi/", Titulo: "Oi", Artista: "Lagum"},
		{URL: "https://www.cifraclub.com.br/fabiano-cambota/oi/", Titulo: "Oi", Artista: "Fabiano Cambota"},
	})

	if len(musicas) != 2 {
		t.Fatalf("%d músicas, want 2: %+v", len(musicas), musicas)
	}
}

// O Songsterr dá um título por faixa ("Solo", "Bass"); são links da mesma
// música.
func TestAgruparJuntaFaixasDoSongsterr(t *testing.T) {
	musicas := agrupar([]entrada{
		{URL: "https://www.cifraclub.com.br/rhcp/cant-stop/", Titulo: "Can't Stop", Artista: "Red Hot Chili Peppers"},
		{URL: "https://www.songsterr.com/a/wsa/red-hot-chili-peppers-cant-stop-tab-s12", Titulo: "Cant Stop Solo", Artista: "Red Hot Chili Peppers"},
	})

	if len(musicas) != 1 {
		t.Fatalf("%d músicas, want 1: %+v", len(musicas), musicas)
	}
	if musicas[0].titulo != "Can't Stop" {
		t.Errorf("título = %q, want %q", musicas[0].titulo, "Can't Stop")
	}
}

// Sem nome vindo do site, o link vira o título — e dois links sem nome não
// podem virar a mesma música.
func TestAgruparSemTituloUsaOLink(t *testing.T) {
	musicas := agrupar([]entrada{
		{URL: "https://chordify.net/chords/uma"},
		{URL: "https://chordify.net/chords/outra"},
	})

	if len(musicas) != 2 {
		t.Fatalf("%d músicas, want 2: %+v", len(musicas), musicas)
	}
	if musicas[0].titulo != "https://chordify.net/chords/uma" {
		t.Errorf("título = %q, want o próprio link", musicas[0].titulo)
	}
}
