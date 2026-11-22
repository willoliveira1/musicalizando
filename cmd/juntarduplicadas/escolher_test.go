package main

import (
	"reflect"
	"testing"

	"agrega-musicas/internal/songs"
)

func TestMelhorGrafiaPrefereOAcento(t *testing.T) {
	cases := [][]string{
		{"Admiravel Chip Novo", "Admirável Chip Novo"},
		{"Admirável Chip Novo", "Admiravel Chip Novo"},
		{"Silencio", "Silêncio"},
		{"Cecilia", "Cecília"},
	}
	want := []string{"Admirável Chip Novo", "Admirável Chip Novo", "Silêncio", "Cecília"}

	for i, opcoes := range cases {
		if got := melhorGrafia(opcoes); got != want[i] {
			t.Errorf("melhorGrafia(%v) = %q, want %q", opcoes, got, want[i])
		}
	}
}

// Sem acento para desempatar, ganha a grafia com menos maiúsculas: as feias
// vieram do endereço da página, que capitaliza toda palavra.
func TestMelhorGrafiaPrefereMenosMaiusculas(t *testing.T) {
	cases := map[string][]string{
		"Bella e o Olmo da Bruxa": {"Bella E O Olmo Da Bruxa", "Bella e o Olmo da Bruxa"},
		"blink-182":               {"Blink 182", "Blink-182", "blink-182"},
		"Os Paralamas do Sucesso": {"Os Paralamas Do Sucesso", "Os Paralamas do Sucesso"},
	}

	for want, opcoes := range cases {
		if got := melhorGrafia(opcoes); got != want {
			t.Errorf("melhorGrafia(%v) = %q, want %q", opcoes, got, want)
		}
	}
}

// Empate nos dois critérios mantém a primeira — que é a mais antiga, porque a
// lista chega na ordem dos ids.
func TestMelhorGrafiaEmpateMantemAPrimeira(t *testing.T) {
	if got := melhorGrafia([]string{"E As Frases?", "E As Frases"}); got != "E As Frases?" {
		t.Errorf("melhorGrafia = %q, want %q", got, "E As Frases?")
	}
}

func TestStatusMaisAvancado(t *testing.T) {
	cases := []struct {
		opcoes []string
		want   string
	}{
		{[]string{songs.StatusNone, songs.StatusLearned}, songs.StatusLearned},
		{[]string{songs.StatusLearning, songs.StatusLearning}, songs.StatusLearning},
		{[]string{songs.StatusWantToLearn, songs.StatusNone}, songs.StatusWantToLearn},
		{[]string{songs.StatusNone, songs.StatusNone}, songs.StatusNone},
	}

	for _, c := range cases {
		if got := statusMaisAvancado(c.opcoes); got != c.want {
			t.Errorf("statusMaisAvancado(%v) = %q, want %q", c.opcoes, got, c.want)
		}
	}
}

func TestJuntarNotas(t *testing.T) {
	if got := juntarNotas([]string{"capotraste 2", "", "capotraste 2", "tocar devagar"}); got != "capotraste 2\n\ntocar devagar" {
		t.Errorf("juntarNotas = %q", got)
	}
	if got := juntarNotas([]string{"", ""}); got != "" {
		t.Errorf("juntarNotas(vazias) = %q, want \"\"", got)
	}
}

func TestAgruparDuplicadasEEscolherQueFica(t *testing.T) {
	musicas := []song{
		{ID: 6, Title: "E As Frases?", Artist: "Bella e o Olmo da Bruxa", Status: songs.StatusLearned, Notes: "capo 2"},
		{ID: 26, Title: "E As Frases", Artist: "Bella E O Olmo Da Bruxa", Status: songs.StatusNone},
		{ID: 83, Title: "Admiravel Chip Novo", Artist: "Pitty", Status: songs.StatusLearning},
		{ID: 84, Title: "Admirável Chip Novo", Artist: "Pitty", Status: songs.StatusLearning},
		{ID: 88, Title: "The End Of Evangelion", Artist: "Bella e o Olmo da Bruxa", Status: songs.StatusLearning},
	}

	grupos := agruparDuplicadas(musicas)
	if len(grupos) != 2 {
		t.Fatalf("%d grupos, want 2: %+v", len(grupos), grupos)
	}

	frases := escolherQueFica(grupos[0])
	if frases.ID != 6 {
		t.Errorf("id = %d, want 6 (a mais antiga fica)", frases.ID)
	}
	if frases.Status != songs.StatusLearned {
		t.Errorf("status = %q, want %q", frases.Status, songs.StatusLearned)
	}
	if frases.Artist != "Bella e o Olmo da Bruxa" {
		t.Errorf("artista = %q", frases.Artist)
	}
	if frases.Notes != "capo 2" {
		t.Errorf("notas = %q, want %q", frases.Notes, "capo 2")
	}

	chip := escolherQueFica(grupos[1])
	if chip.ID != 83 || chip.Title != "Admirável Chip Novo" {
		t.Errorf("fica = #%d %q, want #83 %q", chip.ID, chip.Title, "Admirável Chip Novo")
	}
}

func TestGrafiasDeArtista(t *testing.T) {
	musicas := []song{
		{ID: 1, Artist: "Blink 182"},
		{ID: 2, Artist: "Blink-182"},
		{ID: 3, Artist: "blink-182"},
		{ID: 4, Artist: "Pitty"},
		{ID: 5, Artist: "Pitty"},
	}

	grafias := grafiasDeArtista(musicas)
	if len(grafias) != 1 {
		t.Fatalf("%d artistas com mais de uma grafia, want 1: %+v", len(grafias), grafias)
	}
	if grafias[0].fica != "blink-182" {
		t.Errorf("fica = %q, want %q", grafias[0].fica, "blink-182")
	}
	if want := []string{"Blink 182", "Blink-182"}; !reflect.DeepEqual(grafias[0].outras, want) {
		t.Errorf("outras = %v, want %v", grafias[0].outras, want)
	}
}
