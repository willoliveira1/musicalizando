package chords

import (
	"context"
	"fmt"
	"slices"
	"testing"

	"agrega-musicas/internal/db"
)

func TestLoadSeed(t *testing.T) {
	data, err := LoadSeed(InstrumentGuitar)
	if err != nil {
		t.Fatalf("LoadSeed: %v", err)
	}
	if len(data.Keys) != 12 {
		t.Errorf("roots = %d, want 12", len(data.Keys))
	}
	if len(data.Suffixes) <= 40 {
		t.Errorf("suffixes = %d, want > 40", len(data.Suffixes))
	}
	for _, c := range data.Ordered() {
		if c.Key == "Csharp" || c.Key == "Fsharp" {
			t.Fatalf("key deveria vir com #, veio %q", c.Key)
		}
	}
}

// O teste mais importante da etapa: se a conversão para casas absolutas
// estiver errada, as notas não batem com o midi do próprio chords-db.
func TestAbsoluteFretsMatchMIDI(t *testing.T) {
	tuning := []int{40, 45, 50, 55, 59, 64} // E2 A2 D3 G3 B3 E4
	data, err := LoadSeed(InstrumentGuitar)
	if err != nil {
		t.Fatalf("LoadSeed: %v", err)
	}
	checked := 0
	for _, c := range data.Ordered() {
		for i, p := range c.Positions {
			if len(p.MIDI) == 0 {
				continue
			}
			var got []int
			for s, f := range absoluteAll(p.Frets, p.BaseFret) {
				if f >= 0 {
					got = append(got, tuning[s]+f)
				}
			}
			if !slices.Equal(got, p.MIDI) {
				t.Errorf("%s posição %d (baseFret %d): notas %v, midi %v", DisplayName(c.Key, c.Suffix), i, p.BaseFret, got, p.MIDI)
			}
			checked++
		}
	}
	if checked < 2000 {
		t.Errorf("só %d posições conferidas", checked)
	}
}

func TestSeed(t *testing.T) {
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	ctx := context.Background()

	// Desde a Etapa 22 são dois dicionários: violão e ukulele.
	esperado := map[string]int{}
	for _, instrumento := range Instruments {
		data, err := LoadSeed(instrumento)
		if err != nil {
			t.Fatalf("LoadSeed %s: %v", instrumento, err)
		}
		esperado[instrumento] = len(data.Ordered())
	}

	for run := 1; run <= 2; run++ {
		if err := Seed(ctx, sqlDB); err != nil {
			t.Fatalf("Seed (vez %d): %v", run, err)
		}
		for instrumento, want := range esperado {
			var count int
			if err := sqlDB.QueryRow(`SELECT COUNT(*) FROM chords WHERE instrument = ?`, instrumento).Scan(&count); err != nil {
				t.Fatal(err)
			}
			if count != want {
				t.Errorf("vez %d, %s: chords = %d, want %d", run, instrumento, count, want)
			}
		}
	}

	// F maior posição 2 do chords-db: pestana na 3ª (relativa 1, baseFret 3).
	c, err := NewRepository(sqlDB).GetByRootSuffix(ctx, InstrumentGuitar, "F", "major", false)
	if err != nil || c == nil {
		t.Fatalf("GetByRootSuffix: %v %v", c, err)
	}
	if got := fmt.Sprint(c.Shapes[0].Frets); got != "[1 3 3 2 1 1]" {
		t.Errorf("posição 1 = %s", got)
	}
	if got := fmt.Sprint(c.Shapes[1].Frets, c.Shapes[1].Barres); got != "[-1 3 3 5 6 5] [3]" {
		t.Errorf("posição 2 = %s, want casas e pestana absolutas", got)
	}
}

func TestSeedAppliesOurFixes(t *testing.T) {
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	ctx := context.Background()
	if err := Seed(ctx, sqlDB); err != nil {
		t.Fatalf("Seed: %v", err)
	}
	repo := NewRepository(sqlDB)

	cases := []struct {
		root, suffix string
		position     int
		frets        string
	}{
		{"C", "major", 2, "[0 3 5 5 5 3]"},   // 6ª corda solta
		{"C#", "major", 2, "[-1 4 6 6 6 4]"}, // 6ª corda abafada
		{"D", "major", 3, "[-1 5 7 7 7 5]"},  // 6ª corda abafada
	}
	for _, c := range cases {
		chord, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, c.root, c.suffix, false)
		if err != nil || chord == nil {
			t.Fatalf("%s %s: %v", c.root, c.suffix, err)
		}
		if got := fmt.Sprint(chord.Shapes[c.position-1].Frets); got != c.frets {
			t.Errorf("%s %s posição %d = %s, want %s", c.root, c.suffix, c.position, got, c.frets)
		}
	}

	// A correção também vale para "voltar ao original".
	shapes, err := SeedShapes(InstrumentGuitar, "C", "major")
	if err != nil {
		t.Fatal(err)
	}
	if got := fmt.Sprint(shapes[1].Frets); got != "[0 3 5 5 5 3]" {
		t.Errorf("SeedShapes C maior posição 2 = %s", got)
	}
}

// Ukulele (Etapa 22): dicionário próprio, 4 cordas, afinação reentrante.
func TestUkuleleTemDicionarioProprio(t *testing.T) {
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	ctx := context.Background()

	if err := Seed(ctx, sqlDB); err != nil {
		t.Fatalf("Seed: %v", err)
	}
	repo := NewRepository(sqlDB)

	uke, err := repo.GetByRootSuffix(ctx, InstrumentUkulele, "C", "major", false)
	if err != nil || uke == nil {
		t.Fatalf("C maior de ukulele: %v %v", uke, err)
	}
	if uke.Instrument != InstrumentUkulele {
		t.Errorf("instrumento = %q", uke.Instrument)
	}
	for _, shape := range uke.Shapes {
		if len(shape.Frets) != 4 {
			t.Fatalf("forma de ukulele com %d cordas: %v", len(shape.Frets), shape.Frets)
		}
	}
	// A primeira posição do C de ukulele é 0 0 0 3.
	if got := fmt.Sprint(uke.Shapes[0].Frets); got != "[0 0 0 3]" {
		t.Errorf("C maior posição 1 = %s", got)
	}

	// O mesmo nome existe nos dois instrumentos, sem se misturar.
	violao, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, "C", "major", false)
	if err != nil || violao == nil {
		t.Fatalf("C maior de violão: %v", err)
	}
	if violao.ID == uke.ID || len(violao.Shapes[0].Frets) != 6 {
		t.Errorf("violão e ukulele se misturaram: %+v x %+v", violao.Shapes[0], uke.Shapes[0])
	}

	// A busca não traz o acorde do outro instrumento.
	achados, err := repo.Search(ctx, InstrumentUkulele, "c", 20)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range achados {
		if c.Instrument != InstrumentUkulele {
			t.Errorf("busca de ukulele trouxe %s de %s", c.Name, c.Instrument)
		}
	}

	// As correções de forma são do violão; o ukulele não foi conferido ainda.
	frets, fingers, barres := []int{1, 2, 3, 4}, []int{1, 2, 3, 4}, []int{}
	f, _, _ := applyFix(InstrumentUkulele, "C", "major", 2, frets, fingers, barres)
	if fmt.Sprint(f) != fmt.Sprint(frets) {
		t.Errorf("correção de violão vazou para o ukulele: %v", f)
	}
}
