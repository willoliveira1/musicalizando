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

