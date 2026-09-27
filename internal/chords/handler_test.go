package chords

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"agrega-musicas/internal/db"
)

func newTestMux(t *testing.T) (*http.ServeMux, *Service) {
	t.Helper()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	if err := Seed(context.Background(), sqlDB); err != nil {
		t.Fatalf("Seed: %v", err)
	}
	svc, err := NewService(NewRepository(sqlDB))
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	mux := http.NewServeMux()
	NewHandler(svc).Register(mux)
	return mux, svc
}

func get(t *testing.T, mux *http.ServeMux, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestSearchPutsExactNameFirst(t *testing.T) {
	_, svc := newTestMux(t)
	items, err := svc.Search(context.Background(), InstrumentGuitar, "c#m")
	if err != nil {
		t.Fatal(err)
	}
	if len(items) == 0 || items[0].Name != "C#m" {
		t.Fatalf("primeiro resultado = %+v, want C#m", items)
	}
	if len(items) > searchLimit {
		t.Errorf("resultados = %d, máximo %d", len(items), searchLimit)
	}
}

func TestSearchEnharmonic(t *testing.T) {
	_, svc := newTestMux(t)
	items, _ := svc.Search(context.Background(), InstrumentGuitar, "Db7")
	if len(items) == 0 || items[0].Name != "C#7" {
		t.Fatalf("primeiro resultado = %+v, want C#7", items)
	}
}

func TestHandlerByRootSuffix(t *testing.T) {
	mux, _ := newTestMux(t)
	rec := get(t, mux, "/api/chords?root=C&suffix=major")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	var body struct{ Items []Chord }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].Name != "C" || len(body.Items[0].Shapes) == 0 {
		t.Fatalf("resposta = %s", rec.Body.String())
	}
}

func TestHandlerUnknownChordIsEmptyList(t *testing.T) {
	mux, _ := newTestMux(t)
	rec := get(t, mux, "/api/chords?root=C&suffix=naoexiste")
	if rec.Code != http.StatusOK || rec.Body.String() != "{\"items\":[]}\n" {
		t.Fatalf("status %d, corpo %s", rec.Code, rec.Body.String())
	}
}

func TestHandlerSearchHasNoShapes(t *testing.T) {
	mux, _ := newTestMux(t)
	rec := get(t, mux, "/api/chords?q=c%237")
	var body struct{ Items []map[string]any }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) == 0 || body.Items[0]["name"] != "C#7" {
		t.Fatalf("resposta = %s", rec.Body.String())
	}
	if _, ok := body.Items[0]["shapes"]; ok {
		t.Errorf("busca não deveria trazer shapes: %s", rec.Body.String())
	}
}

func TestHandlerWithoutParamsIsBadRequest(t *testing.T) {
	mux, _ := newTestMux(t)
	for _, path := range []string{"/api/chords", "/api/chords?root=C"} {
		if rec := get(t, mux, path); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400", path, rec.Code)
		}
	}
}

func TestHandlerByID(t *testing.T) {
	mux, _ := newTestMux(t)
	if rec := get(t, mux, "/api/chords/1"); rec.Code != http.StatusOK {
		t.Errorf("id 1: status = %d", rec.Code)
	}
	if rec := get(t, mux, "/api/chords/999999"); rec.Code != http.StatusNotFound {
		t.Errorf("id inexistente: status = %d, want 404", rec.Code)
	}
}

func TestHandlerMeta(t *testing.T) {
	mux, _ := newTestMux(t)
	var meta Meta
	if err := json.Unmarshal(get(t, mux, "/api/chords/meta").Body.Bytes(), &meta); err != nil {
		t.Fatal(err)
	}
	want := []string{"C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"}
	if !slices.Equal(meta.Roots, want) {
		t.Errorf("roots = %v, want só sustenidos: %v", meta.Roots, want)
	}
	if !slices.Contains(suffixes(meta), "/A#") || slices.Contains(suffixes(meta), "/Bb") {
		t.Errorf("o sufixo /Bb deveria aparecer como /A#")
	}
	if meta.Suffixes[0] != (SuffixMeta{"major", "maior"}) || meta.Suffixes[1] != (SuffixMeta{"minor", "menor"}) {
		t.Errorf("suffixes = %v", meta.Suffixes[:2])
	}
}

func suffixes(m Meta) []string {
	out := make([]string, 0, len(m.Suffixes))
	for _, s := range m.Suffixes {
		out = append(out, s.Suffix)
	}
	return out
}

func TestSeedUsesSharpNames(t *testing.T) {
	_, svc := newTestMux(t)
	ctx := context.Background()

	c, err := svc.Get(ctx, InstrumentGuitar, "D#", "minor", false)
	if err != nil || c == nil || c.Name != "D#m" {
		t.Fatalf("D# menor = %+v (%v)", c, err)
	}
	if old, _ := svc.Get(ctx, InstrumentGuitar, "Eb", "minor", false); old != nil {
		t.Errorf("Eb não deveria existir mais: %+v", old)
	}

	// Buscar pela grafia antiga continua achando.
	items, _ := svc.Search(ctx, InstrumentGuitar, "Ebm")
	if len(items) == 0 || items[0].Name != "D#m" {
		t.Errorf("busca por Ebm = %+v, want D#m", items)
	}
}
