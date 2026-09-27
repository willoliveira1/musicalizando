package chords

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func send(t *testing.T, mux *http.ServeMux, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode: %v", err)
		}
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, &buf))
	return rec
}

func decodeChord(t *testing.T, rec *httptest.ResponseRecorder) Chord {
	t.Helper()
	var c Chord
	if err := json.Unmarshal(rec.Body.Bytes(), &c); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return c
}

func validShape() ShapeInput {
	return ShapeInput{
		Root:    "A",
		Suffix:  "m7",
		Frets:   []int{-1, 0, 2, 0, 1, 0},
		Fingers: []int{0, 0, 2, 0, 1, 0},
		Barres:  []int{},
	}
}

func TestCreateShapeInExistingChord(t *testing.T) {
	mux, svc := newTestMux(t)
	ctx := context.Background()

	before, _ := svc.Get(ctx, InstrumentGuitar, "A", "m7", false)
	rec := send(t, mux, http.MethodPost, "/api/chord-shapes", validShape())
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, corpo %s", rec.Code, rec.Body.String())
	}

	chord := decodeChord(t, rec)
	if len(chord.Shapes) != len(before.Shapes)+1 {
		t.Fatalf("shapes = %d, want %d", len(chord.Shapes), len(before.Shapes)+1)
	}
	last := chord.Shapes[len(chord.Shapes)-1]
	if !last.IsCustom {
		t.Errorf("o shape novo deveria ser próprio: %+v", last)
	}
	if fmt.Sprint(last.Frets) != "[-1 0 2 0 1 0]" {
		t.Errorf("frets = %v", last.Frets)
	}
}

func TestCreateShapeCreatesChordWhenMissing(t *testing.T) {
	mux, svc := newTestMux(t)
	ctx := context.Background()

	in := validShape()
	in.Root, in.Suffix = "C", "/A" // combinação que o chords-db não tem
	if existing, _ := svc.Get(ctx, InstrumentGuitar, in.Root, in.Suffix, false); existing != nil {
		t.Fatalf("o acorde não deveria existir antes: %+v", existing)
	}

	rec := send(t, mux, http.MethodPost, "/api/chord-shapes", in)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, corpo %s", rec.Code, rec.Body.String())
	}
	chord := decodeChord(t, rec)
	if chord.Name != "C/A" || len(chord.Shapes) != 1 {
		t.Fatalf("acorde criado = %+v", chord)
	}
}

func TestCreateShapeValidation(t *testing.T) {
	mux, _ := newTestMux(t)
	cases := []struct {
		name  string
		edit  func(*ShapeInput)
		field string
	}{
		{"casas de menos", func(in *ShapeInput) { in.Frets = []int{0, 0, 0} }, "frets"},
		{"casa acima de 24", func(in *ShapeInput) { in.Frets = []int{-1, 0, 2, 0, 1, 25} }, "frets"},
		{"casa abaixo de -1", func(in *ShapeInput) { in.Frets = []int{-2, 0, 2, 0, 1, 0} }, "frets"},
		{"só uma corda soando", func(in *ShapeInput) { in.Frets = []int{-1, -1, -1, -1, -1, 3} }, "frets"},
		{"dedos de menos", func(in *ShapeInput) { in.Fingers = []int{0, 0} }, "fingers"},
		{"dedo 5", func(in *ShapeInput) { in.Fingers = []int{0, 0, 5, 0, 1, 0} }, "fingers"},
		{"pestana fora das casas", func(in *ShapeInput) { in.Barres = []int{7} }, "barres"},
		{"pestanas demais", func(in *ShapeInput) { in.Barres = []int{0, 1, 2} }, "barres"},
		{"tônica desconhecida", func(in *ShapeInput) { in.Root = "Bb" }, "root"},
		{"tipo desconhecido", func(in *ShapeInput) { in.Suffix = "supermaior" }, "suffix"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			in := validShape()
			c.edit(&in)
			rec := send(t, mux, http.MethodPost, "/api/chord-shapes", in)
			if rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422 (corpo %s)", rec.Code, rec.Body.String())
			}
			var body struct {
				Error struct {
					Fields map[string]string `json:"fields"`
				} `json:"error"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if _, ok := body.Error.Fields[c.field]; !ok {
				t.Errorf("erro esperado em %q: %s", c.field, rec.Body.String())
			}
		})
	}
}

func TestEditingAShapeFromTheDictionaryMakesItYours(t *testing.T) {
	mux, svc := newTestMux(t)
	ctx := context.Background()
	chord, _ := svc.Get(ctx, InstrumentGuitar, "C", "major", false)
	id := chord.Shapes[0].ID

	in := validShape()
	in.Frets = []int{-1, 3, 2, 0, 1, 3}
	rec := send(t, mux, http.MethodPut, fmt.Sprintf("/api/chord-shapes/%d", id), in)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT: status = %d, corpo %s", rec.Code, rec.Body.String())
	}
	edited := decodeChord(t, rec).Shapes[0]
	if !edited.IsCustom || fmt.Sprint(edited.Frets) != "[-1 3 2 0 1 3]" {
		t.Errorf("shape editado = %+v", edited)
	}

	// Excluir continua barrado nas formas do dicionário que ninguém tocou.
	intacta := chord.Shapes[1].ID
	if rec := send(t, mux, http.MethodDelete, fmt.Sprintf("/api/chord-shapes/%d", intacta), nil); rec.Code != http.StatusConflict {
		t.Errorf("DELETE de forma intacta: status = %d, want 409", rec.Code)
	}
	// A editada virou sua, então pode ser excluída.
	if rec := send(t, mux, http.MethodDelete, fmt.Sprintf("/api/chord-shapes/%d", id), nil); rec.Code != http.StatusNoContent {
		t.Errorf("DELETE da editada: status = %d, want 204", rec.Code)
	}

	// Voltar ao original devolve a forma do dicionário.
	rec = send(t, mux, http.MethodPost, fmt.Sprintf("/api/chords/%d/restore", chord.ID), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("restore: status = %d, corpo %s", rec.Code, rec.Body.String())
	}
	restored := decodeChord(t, rec).Shapes[0]
	if restored.IsCustom || fmt.Sprint(restored.Frets) != "[-1 3 2 0 1 0]" {
		t.Errorf("shape restaurado = %+v", restored)
	}
}

func TestHiddenShapes(t *testing.T) {
	mux, svc := newTestMux(t)
	ctx := context.Background()
	chord, _ := svc.Get(ctx, InstrumentGuitar, "C", "major", false)
	total := len(chord.Shapes)
	id := chord.Shapes[0].ID

	if rec := send(t, mux, http.MethodPatch, fmt.Sprintf("/api/chord-shapes/%d/hidden", id), HiddenInput{IsHidden: true}); rec.Code != http.StatusOK {
		t.Fatalf("PATCH: status = %d, corpo %s", rec.Code, rec.Body.String())
	}

	visivel, _ := svc.Get(ctx, InstrumentGuitar, "C", "major", false)
	if len(visivel.Shapes) != total-1 {
		t.Errorf("shapes visíveis = %d, want %d", len(visivel.Shapes), total-1)
	}
	comEscondidas, _ := svc.Get(ctx, InstrumentGuitar, "C", "major", true)
	if len(comEscondidas.Shapes) != total {
		t.Errorf("com escondidas = %d, want %d", len(comEscondidas.Shapes), total)
	}
	if !comEscondidas.Shapes[0].IsHidden {
		t.Errorf("o primeiro shape deveria vir marcado como escondido")
	}

	// Escondido não aparece nos favoritos.
	if rec := send(t, mux, http.MethodPatch, fmt.Sprintf("/api/chord-shapes/%d/favorite", id), FavoriteInput{IsFavorite: true}); rec.Code != http.StatusOK {
		t.Fatalf("favoritar: status = %d", rec.Code)
	}
	if items := favoriteItems(t, mux); len(items) != 0 {
		t.Errorf("favoritos = %+v, want vazio (o shape está escondido)", items)
	}

	// Mostrar de novo.
	if rec := send(t, mux, http.MethodPatch, fmt.Sprintf("/api/chord-shapes/%d/hidden", id), HiddenInput{IsHidden: false}); rec.Code != http.StatusOK {
		t.Fatalf("mostrar: status = %d", rec.Code)
	}
	if de, _ := svc.Get(ctx, InstrumentGuitar, "C", "major", false); len(de.Shapes) != total {
		t.Errorf("depois de mostrar = %d shapes, want %d", len(de.Shapes), total)
	}
}

func TestUpdateAndDeleteOwnShape(t *testing.T) {
	mux, svc := newTestMux(t)
	ctx := context.Background()

	created := decodeChord(t, send(t, mux, http.MethodPost, "/api/chord-shapes", validShape()))
	shape := created.Shapes[len(created.Shapes)-1]

	in := validShape()
	in.Frets = []int{-1, 0, 2, 0, 1, 3}
	rec := send(t, mux, http.MethodPut, fmt.Sprintf("/api/chord-shapes/%d", shape.ID), in)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT: status = %d, corpo %s", rec.Code, rec.Body.String())
	}
	updated := decodeChord(t, rec)
	last := updated.Shapes[len(updated.Shapes)-1]
	if fmt.Sprint(last.Frets) != "[-1 0 2 0 1 3]" {
		t.Errorf("frets depois do PUT = %v", last.Frets)
	}

	if rec := send(t, mux, http.MethodDelete, fmt.Sprintf("/api/chord-shapes/%d", shape.ID), nil); rec.Code != http.StatusNoContent {
		t.Fatalf("DELETE: status = %d", rec.Code)
	}
	after, _ := svc.Get(ctx, InstrumentGuitar, "A", "m7", false)
	for _, s := range after.Shapes {
		if s.ID == shape.ID {
			t.Errorf("o shape %d deveria ter sido excluído", shape.ID)
		}
	}

	if rec := send(t, mux, http.MethodPut, "/api/chord-shapes/999999", in); rec.Code != http.StatusNotFound {
		t.Errorf("id inexistente: status = %d, want 404", rec.Code)
	}
}

func TestFavorites(t *testing.T) {
	mux, svc := newTestMux(t)
	ctx := context.Background()

	c, _ := svc.Get(ctx, InstrumentGuitar, "C", "major", false)
	id := c.Shapes[0].ID

	if rec := send(t, mux, http.MethodPatch, fmt.Sprintf("/api/chord-shapes/%d/favorite", id), FavoriteInput{IsFavorite: true}); rec.Code != http.StatusOK {
		t.Fatalf("PATCH: status = %d, corpo %s", rec.Code, rec.Body.String())
	}

	items := favoriteItems(t, mux)
	if len(items) != 1 || items[0].Name != "C" || len(items[0].Shapes) != 1 || items[0].Shapes[0].ID != id {
		t.Fatalf("favoritos = %+v", items)
	}
	if !items[0].Shapes[0].IsFavorite {
		t.Errorf("o shape deveria vir marcado como favorito")
	}

	if rec := send(t, mux, http.MethodPatch, fmt.Sprintf("/api/chord-shapes/%d/favorite", id), FavoriteInput{IsFavorite: false}); rec.Code != http.StatusOK {
		t.Fatalf("PATCH desfazendo: status = %d", rec.Code)
	}
	if items := favoriteItems(t, mux); len(items) != 0 {
		t.Errorf("favoritos depois de desmarcar = %+v", items)
	}
}

func favoriteItems(t *testing.T, mux *http.ServeMux) []Chord {
	t.Helper()
	rec := send(t, mux, http.MethodGet, "/api/chords/favorites", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET favoritos: status = %d", rec.Code)
	}
	var body struct{ Items []Chord }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body.Items
}
