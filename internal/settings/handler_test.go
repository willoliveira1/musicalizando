package settings

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"agrega-musicas/internal/db"
)

type testEnv struct {
	mux   *http.ServeMux
	store *Store
}

func newTestEnv(t *testing.T) testEnv {
	t.Helper()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })

	store := NewStore(sqlDB)
	mux := http.NewServeMux()
	NewHandler(NewService(store)).Register(mux)
	return testEnv{mux: mux, store: store}
}

func (e testEnv) do(t *testing.T, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	rec := httptest.NewRecorder()
	e.mux.ServeHTTP(rec, req)
	return rec
}

type errorResponse struct {
	Error struct {
		Code   string            `json:"code"`
		Fields map[string]string `json:"fields"`
	} `json:"error"`
}

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return v
}

func intPtr(n int) *int { return &n }

func TestTabLimitsDefaults(t *testing.T) {
	env := newTestEnv(t)

	rec := env.do(t, http.MethodGet, "/api/settings/tabs", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body=%s", rec.Code, rec.Body.String())
	}
	got := decode[TabLimits](t, rec)
	if got.MaxOpen == nil || *got.MaxOpen != 10 || got.MaxLoaded != 5 {
		t.Fatalf("limits = %+v (maxOpen=%v), want 10/5", got, got.MaxOpen)
	}
}

func TestTabLimitsPutAndGet(t *testing.T) {
	tests := []struct {
		name string
		in   TabLimits
	}{
		{"com limite", TabLimits{MaxOpen: intPtr(7), MaxLoaded: 3}},
		{"sem limite", TabLimits{MaxOpen: nil, MaxLoaded: 5}},
		{"sem limite com 20 carregadas", TabLimits{MaxOpen: nil, MaxLoaded: 20}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := newTestEnv(t)

			rec := env.do(t, http.MethodPut, "/api/settings/tabs", tt.in)
			if rec.Code != http.StatusOK {
				t.Fatalf("PUT status = %d, body=%s", rec.Code, rec.Body.String())
			}

			got := decode[TabLimits](t, env.do(t, http.MethodGet, "/api/settings/tabs", nil))
			if (got.MaxOpen == nil) != (tt.in.MaxOpen == nil) ||
				(got.MaxOpen != nil && *got.MaxOpen != *tt.in.MaxOpen) ||
				got.MaxLoaded != tt.in.MaxLoaded {
				t.Fatalf("GET = %+v, want %+v", got, tt.in)
			}
		})
	}
}

func TestTabLimitsValidation(t *testing.T) {
	tests := []struct {
		name  string
		in    TabLimits
		field string
	}{
		{"maxOpen 0", TabLimits{MaxOpen: intPtr(0), MaxLoaded: 1}, "maxOpen"},
		{"maxOpen 101", TabLimits{MaxOpen: intPtr(101), MaxLoaded: 5}, "maxOpen"},
		{"maxLoaded 0", TabLimits{MaxOpen: intPtr(10), MaxLoaded: 0}, "maxLoaded"},
		{"maxLoaded 21", TabLimits{MaxOpen: nil, MaxLoaded: 21}, "maxLoaded"},
		{"maxLoaded maior que maxOpen", TabLimits{MaxOpen: intPtr(2), MaxLoaded: 3}, "maxLoaded"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := newTestEnv(t)
			rec := env.do(t, http.MethodPut, "/api/settings/tabs", tt.in)
			if rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422, body=%s", rec.Code, rec.Body.String())
			}
			resp := decode[errorResponse](t, rec)
			if resp.Error.Fields[tt.field] == "" {
				t.Fatalf("fields = %v, want erro em %q", resp.Error.Fields, tt.field)
			}
		})
	}
}

func validState() UIState {
	return UIState{
		SidebarCollapsed: true,
		Tabs: []OpenTab{
			{URL: "https://www.cifraclub.com.br/oasis/wonderwall/", Title: "Wonderwall — Cifra Club", LastViewedAt: "2026-09-17T10:00:00Z"},
			{URL: "https://www.youtube.com/watch?v=6hzrDeceEKc", Title: "Wonderwall — YouTube", LastViewedAt: "2026-09-17T10:05:00Z"},
		},
		ActiveURL: "https://www.youtube.com/watch?v=6hzrDeceEKc",
	}
}

func TestUIStateEmptyByDefault(t *testing.T) {
	env := newTestEnv(t)

	rec := env.do(t, http.MethodGet, "/api/ui-state", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if got := rec.Body.String(); got != "{\"sidebarCollapsed\":false,\"tabs\":[],\"activeUrl\":\"\"}\n" {
		t.Fatalf("body = %s", got)
	}
}

func TestUIStatePutAndGet(t *testing.T) {
	env := newTestEnv(t)
	in := validState()
	in.Tabs[0].Provider = "youtube" // ignorado: o backend recalcula
	in.Tabs[1].Title = "  Wonderwall — YouTube  "

	rec := env.do(t, http.MethodPut, "/api/ui-state", in)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT status = %d, body=%s", rec.Code, rec.Body.String())
	}

	got := decode[UIState](t, env.do(t, http.MethodGet, "/api/ui-state", nil))
	if !got.SidebarCollapsed || got.ActiveURL != in.ActiveURL || len(got.Tabs) != 2 {
		t.Fatalf("GET = %+v", got)
	}
	if got.Tabs[0].Provider != "cifraclub" || got.Tabs[1].Provider != "youtube" {
		t.Fatalf("providers = %q, %q", got.Tabs[0].Provider, got.Tabs[1].Provider)
	}
	if got.Tabs[1].Title != "Wonderwall — YouTube" {
		t.Fatalf("title não foi aparado: %q", got.Tabs[1].Title)
	}
}

func TestUIStateValidation(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(*UIState)
		field  string
	}{
		{"javascript: na URL", func(s *UIState) { s.Tabs[0].URL = "javascript:alert(1)" }, "tabs.0.url"},
		{"URL repetida", func(s *UIState) { s.Tabs[1].URL = s.Tabs[0].URL; s.ActiveURL = "" }, "tabs.1.url"},
		{"título vazio", func(s *UIState) { s.Tabs[0].Title = "   " }, "tabs.0.title"},
		{"data inválida", func(s *UIState) { s.Tabs[1].LastViewedAt = "ontem" }, "tabs.1.lastViewedAt"},
		{"activeUrl fora das abas", func(s *UIState) { s.ActiveURL = "https://example.com/" }, "activeUrl"},
		{"mais de 200 abas", func(s *UIState) {
			s.Tabs = make([]OpenTab, 201)
			s.ActiveURL = ""
		}, "tabs"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := newTestEnv(t)
			in := validState()
			tt.mutate(&in)

			rec := env.do(t, http.MethodPut, "/api/ui-state", in)
			if rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422, body=%s", rec.Code, rec.Body.String())
			}
			resp := decode[errorResponse](t, rec)
			if resp.Error.Fields[tt.field] == "" {
				t.Fatalf("fields = %v, want erro em %q", resp.Error.Fields, tt.field)
			}
		})
	}
}

func TestUIStateInvalidStoredValueReturnsEmpty(t *testing.T) {
	tests := map[string]string{
		"JSON quebrado":   "{não é json",
		"URL perigosa":    `{"sidebarCollapsed":true,"tabs":[{"url":"javascript:alert(1)","title":"x","lastViewedAt":"2026-09-17T10:00:00Z"}],"activeUrl":""}`,
		"activeUrl órfão": `{"sidebarCollapsed":true,"tabs":[],"activeUrl":"https://example.com/"}`,
	}
	for name, raw := range tests {
		t.Run(name, func(t *testing.T) {
			env := newTestEnv(t)
			if err := env.store.Set(context.Background(), keyUIState, raw); err != nil {
				t.Fatalf("Set: %v", err)
			}

			rec := env.do(t, http.MethodGet, "/api/ui-state", nil)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d", rec.Code)
			}
			got := decode[UIState](t, rec)
			if got.SidebarCollapsed || len(got.Tabs) != 0 || got.ActiveURL != "" {
				t.Fatalf("GET = %+v, want estado vazio", got)
			}
		})
	}
}

func TestChordSpelling(t *testing.T) {
	env := newTestEnv(t)

	rec := env.do(t, http.MethodGet, "/api/settings/chords", nil)
	if got := rec.Body.String(); rec.Code != http.StatusOK || got != "{\"spelling\":\"sharp\"}\n" {
		t.Fatalf("padrão: status %d, corpo %s", rec.Code, got)
	}

	if rec := env.do(t, http.MethodPut, "/api/settings/chords", ChordSpelling{Spelling: "flat"}); rec.Code != http.StatusOK {
		t.Fatalf("PUT flat: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	if got := env.do(t, http.MethodGet, "/api/settings/chords", nil).Body.String(); got != "{\"spelling\":\"flat\"}\n" {
		t.Errorf("depois do PUT: %s", got)
	}

	rec = env.do(t, http.MethodPut, "/api/settings/chords", map[string]string{"spelling": "bemol"})
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("valor inválido: status %d", rec.Code)
	}
	if _, ok := decode[errorResponse](t, rec).Error.Fields["spelling"]; !ok {
		t.Errorf("erro esperado no campo spelling: %s", rec.Body.String())
	}

	// Valor estragado no banco: volta ao padrão em vez de dar erro.
	if err := env.store.Set(context.Background(), "chords.spelling", "xxx"); err != nil {
		t.Fatal(err)
	}
	if got := env.do(t, http.MethodGet, "/api/settings/chords", nil).Body.String(); got != "{\"spelling\":\"sharp\"}\n" {
		t.Errorf("valor inválido no banco: %s", got)
	}
}

func TestSiteSettings(t *testing.T) {
	env := newTestEnv(t)

	if got := env.do(t, http.MethodGet, "/api/settings/sites", nil).Body.String(); got != "{\"cifraClubVersion\":\"current\",\"darkTheme\":\"off\"}\n" {
		t.Fatalf("padrão = %s", got)
	}

	if rec := env.do(t, http.MethodPut, "/api/settings/sites", SiteSettings{CifraClubVersion: "legacy"}); rec.Code != http.StatusOK {
		t.Fatalf("PUT legacy: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	if got := env.do(t, http.MethodGet, "/api/settings/sites", nil).Body.String(); got != "{\"cifraClubVersion\":\"legacy\",\"darkTheme\":\"off\"}\n" {
		t.Errorf("depois do PUT = %s", got)
	}

	rec := env.do(t, http.MethodPut, "/api/settings/sites", map[string]string{"cifraClubVersion": "antiga"})
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("valor inválido: status %d", rec.Code)
	}
	if _, ok := decode[errorResponse](t, rec).Error.Fields["cifraClubVersion"]; !ok {
		t.Errorf("erro esperado no campo cifraClubVersion: %s", rec.Body.String())
	}

	// Valor estragado no banco: volta ao padrão em vez de dar erro.
	if err := env.store.Set(context.Background(), "sites.cifraclub_version", "xxx"); err != nil {
		t.Fatal(err)
	}
	if got := env.do(t, http.MethodGet, "/api/settings/sites", nil).Body.String(); got != "{\"cifraClubVersion\":\"current\",\"darkTheme\":\"off\"}\n" {
		t.Errorf("valor inválido no banco = %s", got)
	}
}

// Tema escuro nos sites (Etapa 16): mora nas mesmas rotas da versão do site.
func TestSiteDarkTheme(t *testing.T) {
	env := newTestEnv(t)

	if rec := env.do(t, http.MethodPut, "/api/settings/sites", SiteSettings{CifraClubVersion: "legacy", DarkTheme: "on"}); rec.Code != http.StatusOK {
		t.Fatalf("PUT on: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	if got := env.do(t, http.MethodGet, "/api/settings/sites", nil).Body.String(); got != "{\"cifraClubVersion\":\"legacy\",\"darkTheme\":\"on\"}\n" {
		t.Errorf("depois do PUT = %s", got)
	}

	rec := env.do(t, http.MethodPut, "/api/settings/sites", map[string]string{"cifraClubVersion": "current", "darkTheme": "escuro"})
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("valor inválido: status %d", rec.Code)
	}
	if _, ok := decode[errorResponse](t, rec).Error.Fields["darkTheme"]; !ok {
		t.Errorf("erro esperado no campo darkTheme: %s", rec.Body.String())
	}

	// Valor estragado no banco: volta ao padrão em vez de dar erro.
	if err := env.store.Set(context.Background(), "sites.dark_theme", "xxx"); err != nil {
		t.Fatal(err)
	}
	if got := env.do(t, http.MethodGet, "/api/settings/sites", nil).Body.String(); got != "{\"cifraClubVersion\":\"legacy\",\"darkTheme\":\"off\"}\n" {
		t.Errorf("valor inválido no banco = %s", got)
	}
}

// Menu lateral configurável (Etapa 21).
func TestSidebarSettings(t *testing.T) {
	env := newTestEnv(t)

	padrao := env.do(t, http.MethodGet, "/api/settings/sidebar", nil).Body.String()
	if padrao != "{\"items\":[{\"id\":\"repertoire\",\"hidden\":false},{\"id\":\"chords\",\"hidden\":false},{\"id\":\"tabs\",\"hidden\":false}]}\n" {
		t.Fatalf("padrão = %s", padrao)
	}

	// Ordem trocada e uma tela escondida.
	escolha := SidebarSettings{Items: []SidebarItem{
		{ID: "chords"},
		{ID: "tabs", Hidden: true},
		{ID: "repertoire"},
	}}
	if rec := env.do(t, http.MethodPut, "/api/settings/sidebar", escolha); rec.Code != http.StatusOK {
		t.Fatalf("PUT: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	salvo := decode[SidebarSettings](t, env.do(t, http.MethodGet, "/api/settings/sidebar", nil))
	if len(salvo.Items) != 3 || salvo.Items[0].ID != "chords" || !salvo.Items[1].Hidden || salvo.Items[2].ID != "repertoire" {
		t.Errorf("salvo = %+v", salvo.Items)
	}

	// Tela desconhecida e tela repetida.
	for _, caso := range []SidebarSettings{
		{Items: []SidebarItem{{ID: "metronomo"}}},
		{Items: []SidebarItem{{ID: "chords"}, {ID: "chords"}}},
	} {
		rec := env.do(t, http.MethodPut, "/api/settings/sidebar", caso)
		if rec.Code != http.StatusUnprocessableEntity {
			t.Errorf("%+v: status %d, want 422", caso.Items, rec.Code)
		}
	}

	// Tela que faltou entra no fim: uma tela nova no futuro não some para
	// quem já tem preferência salva.
	if rec := env.do(t, http.MethodPut, "/api/settings/sidebar", SidebarSettings{Items: []SidebarItem{{ID: "tabs"}}}); rec.Code != http.StatusOK {
		t.Fatalf("PUT parcial: status %d", rec.Code)
	}
	completo := decode[SidebarSettings](t, env.do(t, http.MethodGet, "/api/settings/sidebar", nil))
	if len(completo.Items) != 3 || completo.Items[0].ID != "tabs" {
		t.Errorf("completo = %+v", completo.Items)
	}

	// Valor estragado no banco volta ao padrão.
	if err := env.store.Set(context.Background(), "ui.sidebar", "nada disso"); err != nil {
		t.Fatal(err)
	}
	if got := env.do(t, http.MethodGet, "/api/settings/sidebar", nil).Body.String(); got != padrao {
		t.Errorf("valor estragado = %s", got)
	}
}

// Zoom por site (Etapa 24).
func TestSiteZoom(t *testing.T) {
	env := newTestEnv(t)

	if got := env.do(t, http.MethodGet, "/api/settings/site-zoom", nil).Body.String(); got != "{\"items\":{}}\n" {
		t.Fatalf("padrão = %s", got)
	}

	escolha := SiteZoom{Items: map[string]float64{
		"www.cifraclub.com.br": 1.3,
		"www.youtube.com":      1,
	}}
	if rec := env.do(t, http.MethodPut, "/api/settings/site-zoom", escolha); rec.Code != http.StatusOK {
		t.Fatalf("PUT: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	salvo := decode[SiteZoom](t, env.do(t, http.MethodGet, "/api/settings/site-zoom", nil))
	if salvo.Items["www.cifraclub.com.br"] != 1.3 || salvo.Items["www.youtube.com"] != 1 {
		t.Errorf("salvo = %+v", salvo.Items)
	}

	// Zoom fora da faixa e domínio vazio.
	for _, caso := range []SiteZoom{
		{Items: map[string]float64{"www.cifraclub.com.br": 9}},
		{Items: map[string]float64{"www.cifraclub.com.br": 0.1}},
		{Items: map[string]float64{"": 1.2}},
	} {
		if rec := env.do(t, http.MethodPut, "/api/settings/site-zoom", caso); rec.Code != http.StatusUnprocessableEntity {
			t.Errorf("%+v: status %d, want 422", caso.Items, rec.Code)
		}
	}

	// Valor estragado no banco volta ao padrão.
	if err := env.store.Set(context.Background(), "sites.zoom", "nada disso"); err != nil {
		t.Fatal(err)
	}
	if got := env.do(t, http.MethodGet, "/api/settings/site-zoom", nil).Body.String(); got != "{\"items\":{}}\n" {
		t.Errorf("valor estragado = %s", got)
	}
}
