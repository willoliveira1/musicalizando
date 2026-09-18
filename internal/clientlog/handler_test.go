package clientlog

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type testEnv struct {
	mux *http.ServeMux
	out *bytes.Buffer
}

func newTestEnv(t *testing.T) testEnv {
	t.Helper()
	out := &bytes.Buffer{}
	logger := slog.New(slog.NewTextHandler(out, &slog.HandlerOptions{Level: slog.LevelDebug}))
	mux := http.NewServeMux()
	NewHandler(NewService(logger)).Register(mux)
	return testEnv{mux: mux, out: out}
}

func (e testEnv) post(t *testing.T, body []byte) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/logs", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	e.mux.ServeHTTP(rec, req)
	return rec
}

func (e testEnv) postBatch(t *testing.T, b Batch) *httptest.ResponseRecorder {
	t.Helper()
	data, err := json.Marshal(b)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return e.post(t, data)
}

func validEntry() Entry {
	return Entry{Time: "2026-09-18T17:03:21.498Z", Level: "info", Event: "tab.close", Fields: map[string]any{
		"url":    "https://www.cifraclub.com.br/oasis/wonderwall/",
		"reason": "shortcut",
	}}
}

func errorFields(t *testing.T, rec *httptest.ResponseRecorder) map[string]string {
	t.Helper()
	var body struct {
		Error struct {
			Code   string            `json:"code"`
			Fields map[string]string `json:"fields"`
		} `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	if body.Error.Code != "validation" {
		t.Fatalf("code = %q, want validation", body.Error.Code)
	}
	return body.Error.Fields
}

func TestValidBatchWritesOneLinePerEntry(t *testing.T) {
	env := newTestEnv(t)
	debug := Entry{Time: "2026-09-18T17:03:22Z", Level: "debug", Event: "nav", Fields: map[string]any{"path": "/acordes"}}

	rec := env.postBatch(t, Batch{Session: "a81c", Entries: []Entry{validEntry(), debug}})
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body.String())
	}

	lines := strings.Split(strings.TrimSpace(env.out.String()), "\n")
	if len(lines) != 2 {
		t.Fatalf("linhas = %d, want 2:\n%s", len(lines), env.out.String())
	}
	for _, want := range []string{
		"level=INFO", "msg=tab.close", "source=front", "session=a81c",
		"front_time=2026-09-18T17:03:21.498Z", "reason=shortcut", "url=https://www.cifraclub.com.br/oasis/wonderwall/",
	} {
		if !strings.Contains(lines[0], want) {
			t.Errorf("linha 1 sem %q: %s", want, lines[0])
		}
	}
	// Campos em ordem alfabética.
	if strings.Index(lines[0], "reason=") > strings.Index(lines[0], "url=") {
		t.Errorf("campos fora de ordem: %s", lines[0])
	}
	if !strings.Contains(lines[1], "level=DEBUG") || !strings.Contains(lines[1], "path=/acordes") {
		t.Errorf("linha 2 errada: %s", lines[1])
	}
}

func TestValidation(t *testing.T) {
	manyFields := map[string]any{}
	for i := 0; i < 31; i++ {
		manyFields[strings.Repeat("k", i+1)] = i
	}
	cases := []struct {
		name  string
		batch func() Batch
		field string
	}{
		{"sessão vazia", func() Batch { return Batch{Session: "", Entries: []Entry{validEntry()}} }, "session"},
		{"sessão longa", func() Batch { return Batch{Session: strings.Repeat("s", 65), Entries: []Entry{validEntry()}} }, "session"},
		{"sem entradas", func() Batch { return Batch{Session: "s", Entries: nil} }, "entries"},
		{"entradas demais", func() Batch {
			entries := make([]Entry, 201)
			for i := range entries {
				entries[i] = validEntry()
			}
			return Batch{Session: "s", Entries: entries}
		}, "entries"},
		{"nível inválido", func() Batch {
			e := validEntry()
			e.Level = "trace"
			return Batch{Session: "s", Entries: []Entry{e}}
		}, "entries.0.level"},
		{"evento com maiúscula", func() Batch {
			e := validEntry()
			e.Event = "Tab.Close"
			return Batch{Session: "s", Entries: []Entry{validEntry(), e}}
		}, "entries.1.event"},
		{"evento vazio", func() Batch {
			e := validEntry()
			e.Event = ""
			return Batch{Session: "s", Entries: []Entry{e}}
		}, "entries.0.event"},
		{"evento longo", func() Batch {
			e := validEntry()
			e.Event = strings.Repeat("a", 101)
			return Batch{Session: "s", Entries: []Entry{e}}
		}, "entries.0.event"},
		{"campos demais", func() Batch {
			e := validEntry()
			e.Fields = manyFields
			return Batch{Session: "s", Entries: []Entry{e}}
		}, "entries.0.fields"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			env := newTestEnv(t)
			rec := env.postBatch(t, c.batch())
			if rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422", rec.Code)
			}
			if _, ok := errorFields(t, rec)[c.field]; !ok {
				t.Errorf("erro esperado em %q: %s", c.field, rec.Body.String())
			}
			if env.out.Len() != 0 {
				t.Errorf("lote inválido não deveria gravar nada:\n%s", env.out.String())
			}
		})
	}
}

func TestLongTextIsTruncated(t *testing.T) {
	env := newTestEnv(t)
	e := validEntry()
	e.Fields = map[string]any{"stack": strings.Repeat("x", 5000)}

	if rec := env.postBatch(t, Batch{Session: "s", Entries: []Entry{e}}); rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d", rec.Code)
	}
	out := env.out.String()
	if !strings.Contains(out, strings.Repeat("x", 4000)+"…") || strings.Contains(out, strings.Repeat("x", 4001)) {
		t.Errorf("texto deveria ser cortado em 4000 caracteres com …")
	}
}

func TestObjectFieldIsWrittenAsJSON(t *testing.T) {
	env := newTestEnv(t)
	e := validEntry()
	e.Fields = map[string]any{"limits": map[string]any{"maxOpen": 10}, "count": 3, "ok": true}

	if rec := env.postBatch(t, Batch{Session: "s", Entries: []Entry{e}}); rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d", rec.Code)
	}
	out := env.out.String()
	for _, want := range []string{`limits="{\"maxOpen\":10}"`, "count=3", "ok=true"} {
		if !strings.Contains(out, want) {
			t.Errorf("sem %q: %s", want, out)
		}
	}
}

func TestBodyTooLarge(t *testing.T) {
	env := newTestEnv(t)
	e := validEntry()
	e.Fields = map[string]any{"stack": strings.Repeat("x", 300<<10)}
	if rec := env.postBatch(t, Batch{Session: "s", Entries: []Entry{e}}); rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestInvalidJSON(t *testing.T) {
	env := newTestEnv(t)
	if rec := env.post(t, []byte("{")); rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}
