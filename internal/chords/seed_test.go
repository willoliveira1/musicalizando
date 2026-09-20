package chords

import (
	"context"
	"fmt"
	"slices"
	"testing"

	"agrega-musicas/internal/db"
)

func TestLoadSeed(t *testing.T) {
	data, err := LoadSeed()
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
	data, err := LoadSeed()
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

	data, _ := LoadSeed()
	want := len(data.Ordered())

	for run := 1; run <= 2; run++ {
		if err := Seed(ctx, sqlDB); err != nil {
			t.Fatalf("Seed (vez %d): %v", run, err)
		}
		var count int
		if err := sqlDB.QueryRow(`SELECT COUNT(*) FROM chords`).Scan(&count); err != nil {
			t.Fatal(err)
		}
		if count != want {
			t.Errorf("vez %d: chords = %d, want %d", run, count, want)
		}
	}

	// C maior posição 2 do chords-db: pestana na 3ª (relativa 1, baseFret 3).
	c, err := NewRepository(sqlDB).GetByRootSuffix(ctx, "C", "major")
	if err != nil || c == nil {
		t.Fatalf("GetByRootSuffix: %v %v", c, err)
	}
	if got := fmt.Sprint(c.Shapes[0].Frets); got != "[-1 3 2 0 1 0]" {
		t.Errorf("posição 1 = %s", got)
	}
	if got := fmt.Sprint(c.Shapes[1].Frets, c.Shapes[1].Barres); got != "[3 3 5 5 5 3] [3]" {
		t.Errorf("posição 2 = %s, want casas e pestana absolutas", got)
	}
}
