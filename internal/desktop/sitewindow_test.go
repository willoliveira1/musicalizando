package desktop

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func validState() SiteWindowState {
	return SiteWindowState{
		Loaded: []SiteWindow{
			{ID: "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall", URL: "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall"},
		},
		Visible: "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall",
		Area:    SiteArea{X: 220, Y: 40, Width: 1000, Height: 700, Scale: 1.25},
	}
}

func putState(t *testing.T, fake *Fake, state any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if err := json.NewEncoder(&buf).Encode(state); err != nil {
		t.Fatalf("encode: %v", err)
	}
	mux := http.NewServeMux()
	NewHandler(fake, testDataDir).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/site-windows", &buf))
	return rec
}

func TestSyncSiteWindows(t *testing.T) {
	fake := &Fake{}
	rec := putState(t, fake, validState())

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, corpo %s", rec.Code, rec.Body.String())
	}
	if len(fake.SiteWindowStates) != 1 {
		t.Fatalf("estados recebidos = %d, want 1", len(fake.SiteWindowStates))
	}
	got := fake.SiteWindowStates[0]
	if got.Visible != validState().Visible || len(got.Loaded) != 1 || got.Area.Scale != 1.25 {
		t.Errorf("estado = %+v", got)
	}
}

func TestSyncSiteWindowsEmpty(t *testing.T) {
	fake := &Fake{}
	empty := SiteWindowState{Loaded: []SiteWindow{}, Visible: "", Area: SiteArea{Width: 800, Height: 600, Scale: 1}}
	if rec := putState(t, fake, empty); rec.Code != http.StatusNoContent {
		t.Fatalf("estado vazio: status = %d, corpo %s", rec.Code, rec.Body.String())
	}
}

func TestSyncSiteWindowsValidation(t *testing.T) {
	cases := []struct {
		name  string
		edit  func(*SiteWindowState)
		field string
	}{
		{"url inválida", func(s *SiteWindowState) { s.Loaded[0].URL = "javascript:alert(1)" }, "loaded.0.url"},
		{"sem id", func(s *SiteWindowState) { s.Loaded[0].ID = "" }, "loaded.0.id"},
		{"visível fora das carregadas", func(s *SiteWindowState) { s.Visible = "https://outro.com" }, "visible"},
		{"escala zero", func(s *SiteWindowState) { s.Area.Scale = 0 }, "area.scale"},
		{"escala absurda", func(s *SiteWindowState) { s.Area.Scale = 9 }, "area.scale"},
		{"área sem tamanho", func(s *SiteWindowState) { s.Area.Width = 0 }, "area"},
		{"janelas demais", func(s *SiteWindowState) {
			for i := 0; i < 21; i++ {
				s.Loaded = append(s.Loaded, SiteWindow{ID: "https://x.com/" + string(rune('a'+i)), URL: "https://x.com"})
			}
		}, "loaded"},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			fake := &Fake{}
			state := validState()
			c.edit(&state)
			rec := putState(t, fake, state)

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
			if len(fake.SiteWindowStates) != 0 {
				t.Errorf("estado inválido não deveria chegar ao sistema operacional")
			}
		})
	}
}
