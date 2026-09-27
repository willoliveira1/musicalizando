package chords

import (
	"context"
	"testing"

	"agrega-musicas/internal/db"
)

// O que esta etapa existe para garantir: pôr o dicionário em dia nunca apaga
// o que é do usuário. Antes da Etapa 18 a correção era DELETE + recarga, e
// levava junto formas próprias, escondidas e favoritas.
func TestSyncSeedNaoApagaOQueEDoUsuario(t *testing.T) {
	ctx := context.Background()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	defer sqlDB.Close()

	if err := Seed(ctx, sqlDB); err != nil {
		t.Fatalf("Seed: %v", err)
	}
	repo := NewRepository(sqlDB)

	// Uma forma própria, uma do dicionário escondida e outra favoritada.
	if _, err := repo.CreateShape(ctx, InstrumentGuitar, "C", "major", []int{-1, 3, 2, 0, 1, 0}, []int{0, 3, 2, 0, 1, 0}, []int{}); err != nil {
		t.Fatalf("CreateShape: %v", err)
	}
	acorde, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, "C", "major", true)
	if err != nil || acorde == nil {
		t.Fatalf("GetByRootSuffix: %v", err)
	}
	if len(acorde.Shapes) < 3 {
		t.Fatalf("esperava várias formas em C, veio %d", len(acorde.Shapes))
	}
	escondida, favorita := acorde.Shapes[0].ID, acorde.Shapes[1].ID
	if err := repo.SetHidden(ctx, escondida, true); err != nil {
		t.Fatal(err)
	}
	if err := repo.SetFavorite(ctx, favorita, true); err != nil {
		t.Fatal(err)
	}

	// Uma forma do dicionário alterada pelo usuário.
	alterada := acorde.Shapes[2].ID
	minhas := []int{1, 1, 1, 1, 1, 1}
	if err := repo.UpdateShape(ctx, alterada, minhas, minhas, []int{1}); err != nil {
		t.Fatal(err)
	}

	antes, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, "C", "major", true)
	if err != nil {
		t.Fatal(err)
	}

	// A recarga do dicionário, que antes apagava tudo.
	if _, err := SyncSeed(ctx, sqlDB); err != nil {
		t.Fatalf("SyncSeed: %v", err)
	}

	depois, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, "C", "major", true)
	if err != nil {
		t.Fatal(err)
	}
	if len(depois.Shapes) != len(antes.Shapes) {
		t.Fatalf("número de formas mudou: antes %d, depois %d", len(antes.Shapes), len(depois.Shapes))
	}

	porID := map[int64]Shape{}
	for _, s := range depois.Shapes {
		porID[s.ID] = s
	}
	if s, ok := porID[escondida]; !ok || !s.IsHidden {
		t.Errorf("a forma escondida sumiu ou voltou a aparecer: %+v", s)
	}
	if s, ok := porID[favorita]; !ok || !s.IsFavorite {
		t.Errorf("a favorita sumiu ou deixou de ser favorita: %+v", s)
	}
	if s, ok := porID[alterada]; !ok || !s.IsCustom || s.Frets[0] != 1 {
		t.Errorf("a forma alterada pelo usuário foi mexida: %+v", s)
	}
	propria := false
	for _, s := range depois.Shapes {
		if s.IsCustom && s.ID != alterada {
			propria = true
		}
	}
	if !propria {
		t.Error("a forma própria do usuário sumiu")
	}
}

// Uma correção no dicionário chega às formas que o usuário não tocou.
func TestSyncSeedAtualizaFormaDoDicionario(t *testing.T) {
	ctx := context.Background()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	defer sqlDB.Close()

	if err := Seed(ctx, sqlDB); err != nil {
		t.Fatalf("Seed: %v", err)
	}
	repo := NewRepository(sqlDB)

	acorde, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, "C", "major", true)
	if err != nil || acorde == nil {
		t.Fatalf("GetByRootSuffix: %v", err)
	}
	original := acorde.Shapes[0]

	// Simula um banco que ficou com a forma antiga (é o que um usuário teria
	// antes de uma correção como as da Etapa 15).
	if _, err := sqlDB.ExecContext(ctx, `
		UPDATE chord_shapes SET frets = '[9,9,9,9,9,9]' WHERE id = ?
	`, original.ID); err != nil {
		t.Fatal(err)
	}

	gravadas, err := SyncSeed(ctx, sqlDB)
	if err != nil {
		t.Fatalf("SyncSeed: %v", err)
	}
	if gravadas != 1 {
		t.Errorf("gravadas = %d, esperava 1", gravadas)
	}

	depois, err := repo.GetByRootSuffix(ctx, InstrumentGuitar, "C", "major", true)
	if err != nil {
		t.Fatal(err)
	}
	if depois.Shapes[0].Frets[0] != original.Frets[0] || depois.Shapes[0].Frets[1] != original.Frets[1] {
		t.Errorf("a correção não chegou: %v, esperava %v", depois.Shapes[0].Frets, original.Frets)
	}

	// Rodar de novo não escreve nada.
	if gravadas, err := SyncSeed(ctx, sqlDB); err != nil || gravadas != 0 {
		t.Errorf("segunda passada gravou %d (err=%v), esperava 0", gravadas, err)
	}
}
