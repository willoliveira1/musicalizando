package tabs

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"agrega-musicas/internal/db"
)

func newTestMux(t *testing.T) *http.ServeMux {
	t.Helper()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })

	mux := http.NewServeMux()
	NewHandler(NewService(NewRepository(sqlDB))).Register(mux)
	return mux
}

func do(t *testing.T, mux *http.ServeMux, method, path string, body any) *httptest.ResponseRecorder {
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

const content = `{"version":1,"staveWidth":60,"staves":[{"columns":[["","1","","","",""]]}]}`

func validInput() map[string]any {
	return map[string]any{
		"title":      "Minha tab",
		"tuning":     []string{"E2", "A2", "D3", "G3", "B3", "E4"},
		"tuningName": "standard",
		"bpm":        80,
		"content":    json.RawMessage(content),
	}
}

func decodeTab(t *testing.T, rec *httptest.ResponseRecorder) Tab {
	t.Helper()
	var tab Tab
	if err := json.Unmarshal(rec.Body.Bytes(), &tab); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return tab
}

func TestCRUD(t *testing.T) {
	mux := newTestMux(t)

	rec := do(t, mux, http.MethodPost, "/api/tabs", validInput())
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	created := decodeTab(t, rec)
	if created.Title != "Minha tab" || created.BPM != 80 || len(created.Tuning) != 6 {
		t.Fatalf("tab criada = %+v", created)
	}

	// O conteúdo volta como objeto, não como texto, e igual ao enviado.
	var sent, got any
	_ = json.Unmarshal([]byte(content), &sent)
	if err := json.Unmarshal(created.Content, &got); err != nil {
		t.Fatalf("content não é JSON: %v", err)
	}
	if want, have := mustJSON(t, sent), mustJSON(t, got); want != have {
		t.Errorf("content = %s, want %s", have, want)
	}

	var list struct{ Items []ListItem }
	if err := json.Unmarshal(do(t, mux, http.MethodGet, "/api/tabs", nil).Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	if len(list.Items) != 1 || list.Items[0].Title != "Minha tab" {
		t.Fatalf("lista = %+v", list.Items)
	}

	in := validInput()
	in["title"] = "  Outro nome  "
	in["bpm"] = 120
	updated := decodeTab(t, do(t, mux, http.MethodPut, path(created.ID), in))
	if updated.Title != "Outro nome" || updated.BPM != 120 {
		t.Errorf("tab atualizada = %+v", updated)
	}

	if rec := do(t, mux, http.MethodGet, path(created.ID), nil); rec.Code != http.StatusOK {
		t.Errorf("GET: status %d", rec.Code)
	}
	if rec := do(t, mux, http.MethodDelete, path(created.ID), nil); rec.Code != http.StatusNoContent {
		t.Errorf("DELETE: status %d", rec.Code)
	}
	if rec := do(t, mux, http.MethodGet, path(created.ID), nil); rec.Code != http.StatusNotFound {
		t.Errorf("GET depois de excluir: status %d, want 404", rec.Code)
	}
	if rec := do(t, mux, http.MethodPut, path(created.ID), validInput()); rec.Code != http.StatusNotFound {
		t.Errorf("PUT inexistente: status %d, want 404", rec.Code)
	}
	if rec := do(t, mux, http.MethodDelete, path(created.ID), nil); rec.Code != http.StatusNotFound {
		t.Errorf("DELETE inexistente: status %d, want 404", rec.Code)
	}
}

func TestValidation(t *testing.T) {
	cases := []struct {
		name  string
		edit  func(map[string]any)
		field string
	}{
		{"sem título", func(in map[string]any) { in["title"] = "   " }, "title"},
		{"afinação com 5 cordas", func(in map[string]any) { in["tuning"] = []string{"E2", "A2", "D3", "G3", "B3"} }, "tuning"},
		{"nota inválida", func(in map[string]any) { in["tuning"] = []string{"H2", "A2", "D3", "G3", "B3", "E4"} }, "tuning"},
		{"nota sem oitava", func(in map[string]any) { in["tuning"] = []string{"E", "A2", "D3", "G3", "B3", "E4"} }, "tuning"},
		{"sem nome de afinação", func(in map[string]any) { in["tuningName"] = "" }, "tuningName"},
		{"instrumento desconhecido", func(in map[string]any) { in["instrument"] = "cavaquinho" }, "instrument"},
		{"baixo com 6 cordas", func(in map[string]any) { in["instrument"] = "bass" }, "tuning"},
		{"violão com 4 cordas", func(in map[string]any) { in["tuning"] = []string{"E1", "A1", "D2", "G2"} }, "tuning"},
		{"bpm 10", func(in map[string]any) { in["bpm"] = 10 }, "bpm"},
		{"bpm 500", func(in map[string]any) { in["bpm"] = 500 }, "bpm"},
		{"content sem version", func(in map[string]any) { in["content"] = json.RawMessage(`{"staves":[]}`) }, "content"},
		{"content com outra versão", func(in map[string]any) { in["content"] = json.RawMessage(`{"version":2,"staves":[]}`) }, "content"},
		{"content sem staves", func(in map[string]any) { in["content"] = json.RawMessage(`{"version":1}`) }, "content"},
		{"content que não é JSON", func(in map[string]any) { in["content"] = json.RawMessage(`"texto"`) }, "content"},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			mux := newTestMux(t)
			in := validInput()
			c.edit(in)
			rec := do(t, mux, http.MethodPost, "/api/tabs", in)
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

func path(id int64) string { return "/api/tabs/" + itoa(id) }

func itoa(id int64) string {
	data, _ := json.Marshal(id)
	return string(data)
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	data, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

// Instrumento da tablatura (Etapa 22): baixo e ukulele têm 4 cordas, e quem
// não informa nada continua sendo violão (as tablaturas de antes).
func TestInstrumento(t *testing.T) {
	mux := newTestMux(t)

	baixo := validInput()
	baixo["title"] = "Linha de baixo"
	baixo["instrument"] = "bass"
	baixo["tuning"] = []string{"E1", "A1", "D2", "G2"}
	baixo["tuningName"] = "bass-standard"

	rec := do(t, mux, http.MethodPost, "/api/tabs", baixo)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST baixo: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	criada := decodeTab(t, rec)
	if criada.Instrument != "bass" || len(criada.Tuning) != 4 {
		t.Errorf("tablatura = %+v", criada)
	}

	// Sem instrumento informado: violão.
	semInstrumento := decodeTab(t, do(t, mux, http.MethodPost, "/api/tabs", validInput()))
	if semInstrumento.Instrument != "guitar" {
		t.Errorf("instrumento padrão = %q, want guitar", semInstrumento.Instrument)
	}

	// O ukulele também tem 4 cordas.
	uke := validInput()
	uke["instrument"] = "ukulele"
	uke["tuning"] = []string{"G4", "C4", "E4", "A4"}
	uke["tuningName"] = "ukulele-standard"
	if rec := do(t, mux, http.MethodPost, "/api/tabs", uke); rec.Code != http.StatusCreated {
		t.Fatalf("POST ukulele: status %d, corpo %s", rec.Code, rec.Body.String())
	}

	// A lista mostra o instrumento de cada uma.
	rec = do(t, mux, http.MethodGet, "/api/tabs", nil)
	var lista struct {
		Items []ListItem `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &lista); err != nil {
		t.Fatal(err)
	}
	instrumentos := map[string]bool{}
	for _, item := range lista.Items {
		instrumentos[item.Instrument] = true
	}
	for _, esperado := range []string{"bass", "guitar", "ukulele"} {
		if !instrumentos[esperado] {
			t.Errorf("a lista não trouxe %s: %+v", esperado, lista.Items)
		}
	}

	// Trocar o instrumento na edição também vale.
	editada := validInput()
	editada["instrument"] = "ukulele"
	editada["tuning"] = []string{"G4", "C4", "E4", "A4"}
	editada["tuningName"] = "ukulele-standard"
	if rec := do(t, mux, http.MethodPut, path(criada.ID), editada); rec.Code != http.StatusOK {
		t.Fatalf("PUT: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	if depois := decodeTab(t, do(t, mux, http.MethodGet, path(criada.ID), nil)); depois.Instrument != "ukulele" {
		t.Errorf("depois do PUT = %+v", depois)
	}
}
