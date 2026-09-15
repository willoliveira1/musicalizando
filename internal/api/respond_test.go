package api

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"agrega-musicas/internal/apperr"
)

func TestWriteErrorKinds(t *testing.T) {
	cases := []struct {
		name       string
		err        error
		wantStatus int
		wantCode   string
	}{
		{"bad request", apperr.BadRequest("ruim"), http.StatusBadRequest, "bad_request"},
		{"not found", apperr.NotFound("não achou"), http.StatusNotFound, "not_found"},
		{"conflict", apperr.Conflict("conflito"), http.StatusConflict, "conflict"},
		{"validation", apperr.Validation(map[string]string{"title": "obrigatório"}), http.StatusUnprocessableEntity, "validation"},
		{"generic error", errors.New("boom"), http.StatusInternalServerError, "internal"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/x", nil)
			rec := httptest.NewRecorder()

			WriteError(rec, req, tc.err)

			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tc.wantStatus)
			}

			var got errorResponse
			if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
				t.Fatalf("decode: %v", err)
			}
			if got.Error.Code != tc.wantCode {
				t.Errorf("code = %q, want %q", got.Error.Code, tc.wantCode)
			}
		})
	}
}

func TestWriteErrorValidationIncludesFields(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/x", nil)
	rec := httptest.NewRecorder()

	WriteError(rec, req, apperr.Validation(map[string]string{"title": "obrigatório"}))

	var got errorResponse
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.Error.Fields["title"] != "obrigatório" {
		t.Errorf("fields[title] = %q, want %q", got.Error.Fields["title"], "obrigatório")
	}
}
