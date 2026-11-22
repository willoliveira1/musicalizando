package songs

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"agrega-musicas/internal/db"
)

func newTestHandler(t *testing.T) *Handler {
	t.Helper()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	return NewHandler(NewService(NewRepository(sqlDB)))
}

func doRequest(t *testing.T, mux *http.ServeMux, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var reader *bytes.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(b)
	} else {
		reader = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, path, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestHandlerCreate201(t *testing.T) {
	h := newTestHandler(t)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Links:  []LinkInput{{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"}},
	})

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201, body=%s", rec.Code, rec.Body.String())
	}

	var song Song
	if err := json.NewDecoder(rec.Body).Decode(&song); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if song.ID == 0 {
		t.Fatalf("song.ID = 0")
	}
}

func TestHandlerGetNotFound(t *testing.T) {
	h := newTestHandler(t)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := doRequest(t, mux, http.MethodGet, "/api/songs/999", nil)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404, body=%s", rec.Code, rec.Body.String())
	}
}

func TestHandlerUpdateInvalid422(t *testing.T) {
	h := newTestHandler(t)
	mux := http.NewServeMux()
	h.Register(mux)

	createRec := doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Links:  []LinkInput{{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"}},
	})
	var song Song
	if err := json.NewDecoder(createRec.Body).Decode(&song); err != nil {
		t.Fatalf("decode create: %v", err)
	}

	rec := doRequest(t, mux, http.MethodPut, "/api/songs/"+strconv.FormatInt(song.ID, 10), Input{
		Title:  "",
		Artist: "Oasis",
		Links:  []LinkInput{{URL: "ftp://x"}},
	})

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422, body=%s", rec.Code, rec.Body.String())
	}

	var body struct {
		Error struct {
			Fields map[string]string `json:"fields"`
		} `json:"error"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatalf("decode error body: %v", err)
	}
	if _, ok := body.Error.Fields["title"]; !ok {
		t.Fatalf("fields = %v, want key title", body.Error.Fields)
	}
	if _, ok := body.Error.Fields["links.0.url"]; !ok {
		t.Fatalf("fields = %v, want key links.0.url", body.Error.Fields)
	}
}

func TestUpdateStatusOnly(t *testing.T) {
	mux := http.NewServeMux()
	newTestHandler(t).Register(mux)

	rec := doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Status: "want_to_learn",
		Notes:  "com capotraste",
		Links:  []LinkInput{{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"}},
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST: status %d, corpo %s", rec.Code, rec.Body.String())
	}
	var created Song
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}

	path := "/api/songs/" + strconv.FormatInt(created.ID, 10) + "/status"
	rec = doRequest(t, mux, http.MethodPatch, path, StatusInput{Status: "learned"})
	if rec.Code != http.StatusOK {
		t.Fatalf("PATCH: status %d, corpo %s", rec.Code, rec.Body.String())
	}

	// Só o status muda: título, artista, anotações e links continuam.
	var updated Song
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatal(err)
	}
	if updated.Status != "learned" || updated.Title != "Wonderwall" || updated.Notes != "com capotraste" {
		t.Fatalf("música = %+v", updated)
	}
	if len(updated.Links) != 1 {
		t.Errorf("links = %+v", updated.Links)
	}

	if rec := doRequest(t, mux, http.MethodPatch, path, map[string]string{"status": "aprendendo"}); rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status inválido: %d, want 422", rec.Code)
	}
	if rec := doRequest(t, mux, http.MethodPatch, "/api/songs/999999/status", StatusInput{Status: "learned"}); rec.Code != http.StatusNotFound {
		t.Errorf("id inexistente: %d, want 404", rec.Code)
	}
}

// Rotas do estilo musical (Etapa 16). O caminho literal /genres não pode ser
// engolido por /{id}.
func TestHandlerGenres(t *testing.T) {
	h := newTestHandler(t)
	mux := http.NewServeMux()
	h.Register(mux)

	if rec := doRequest(t, mux, http.MethodGet, "/api/songs/genres", nil); rec.Code != http.StatusOK {
		t.Fatalf("lista vazia: status %d, corpo %s", rec.Code, rec.Body.String())
	} else if rec.Body.String() != "{\"items\":[]}\n" {
		t.Errorf("sem músicas, genres = %s", rec.Body.String())
	}

	criado := doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title: "Wonderwall", Artist: "Oasis", Genre: "Rock",
		Links: []LinkInput{{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"}},
	})
	if criado.Code != http.StatusCreated {
		t.Fatalf("POST: status %d, corpo %s", criado.Code, criado.Body.String())
	}
	var song Song
	if err := json.Unmarshal(criado.Body.Bytes(), &song); err != nil {
		t.Fatal(err)
	}
	if song.Genre != "Rock" {
		t.Errorf("genre no POST = %q", song.Genre)
	}

	var lista struct {
		Items []string `json:"items"`
	}
	rec := doRequest(t, mux, http.MethodGet, "/api/songs/genres", nil)
	if err := json.Unmarshal(rec.Body.Bytes(), &lista); err != nil {
		t.Fatal(err)
	}
	if len(lista.Items) != 1 || lista.Items[0] != "Rock" {
		t.Errorf("genres = %v", lista.Items)
	}

	path := "/api/songs/" + strconv.FormatInt(song.ID, 10) + "/genre"
	trocada := doRequest(t, mux, http.MethodPatch, path, GenreInput{Genre: "Britpop"})
	if trocada.Code != http.StatusOK {
		t.Fatalf("PATCH genre: status %d, corpo %s", trocada.Code, trocada.Body.String())
	}
	if err := json.Unmarshal(trocada.Body.Bytes(), &song); err != nil {
		t.Fatal(err)
	}
	if song.Genre != "Britpop" {
		t.Errorf("genre depois do PATCH = %q", song.Genre)
	}

	if rec := doRequest(t, mux, http.MethodPatch, "/api/songs/9999/genre", GenreInput{Genre: "Rock"}); rec.Code != http.StatusNotFound {
		t.Errorf("id inexistente: status %d", rec.Code)
	}
}

// Etapa 27: cadastrar uma música equivalente a uma que já existe não cria
// outra — responde 200 com a música que recebeu os links, e é por esse 200
// que a tela sabe avisar "link adicionado" em vez de "música cadastrada".
func TestHandlerCreate200AoJuntar(t *testing.T) {
	h := newTestHandler(t)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title:  "Admirável Chip Novo",
		Artist: "Pitty",
		Links:  []LinkInput{{URL: "https://www.cifraclub.com.br/pitty/admiravel-chip-novo/"}},
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201, body=%s", rec.Code, rec.Body.String())
	}

	rec = doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title:  "Admiravel Chip Novo",
		Artist: "Pitty",
		Links:  []LinkInput{{URL: "https://www.youtube.com/watch?v=abc123"}},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200, body=%s", rec.Code, rec.Body.String())
	}

	var song Song
	if err := json.Unmarshal(rec.Body.Bytes(), &song); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if song.Title != "Admirável Chip Novo" || len(song.Links) != 2 {
		t.Fatalf("song = %+v, want a acentuada com 2 links", song)
	}

	rec = doRequest(t, mux, http.MethodGet, "/api/songs", nil)
	var lista struct {
		Items []Song `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &lista); err != nil {
		t.Fatalf("unmarshal lista: %v", err)
	}
	if len(lista.Items) != 1 {
		t.Fatalf("%d músicas na lista, want 1", len(lista.Items))
	}
}

func TestHandlerUpdate409(t *testing.T) {
	h := newTestHandler(t)
	mux := http.NewServeMux()
	h.Register(mux)

	doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title: "Admirável Chip Novo", Artist: "Pitty",
		Links: []LinkInput{{URL: "https://www.cifraclub.com.br/pitty/admiravel-chip-novo/"}},
	})
	rec := doRequest(t, mux, http.MethodPost, "/api/songs", Input{
		Title: "Equalize", Artist: "Pitty",
		Links: []LinkInput{{URL: "https://www.cifraclub.com.br/pitty/equalize/"}},
	})
	var outra Song
	if err := json.Unmarshal(rec.Body.Bytes(), &outra); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}

	rec = doRequest(t, mux, http.MethodPut, "/api/songs/"+strconv.FormatInt(outra.ID, 10), Input{
		Title: "Admiravel Chip Novo", Artist: "Pitty",
		Links: []LinkInput{{URL: "https://www.cifraclub.com.br/pitty/equalize/"}},
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("status = %d, want 409, body=%s", rec.Code, rec.Body.String())
	}
}
