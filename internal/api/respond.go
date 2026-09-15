package api

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"agrega-musicas/internal/apperr"
)

func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func WriteNoContent(w http.ResponseWriter) {
	w.WriteHeader(http.StatusNoContent)
}

type errorBody struct {
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

type errorResponse struct {
	Error errorBody `json:"error"`
}

var kindStatus = map[apperr.Kind]int{
	apperr.KindBadRequest: http.StatusBadRequest,
	apperr.KindNotFound:   http.StatusNotFound,
	apperr.KindConflict:   http.StatusConflict,
	apperr.KindValidation: http.StatusUnprocessableEntity,
}

// WriteError responde um erro no formato padrão da API. Erros de domínio
// (*apperr.Error) viram o status e o código correspondentes; qualquer outro
// erro é logado e responde 500 sem detalhes internos.
func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	var appErr *apperr.Error
	if errors.As(err, &appErr) {
		status, ok := kindStatus[appErr.Kind]
		if !ok {
			status = http.StatusInternalServerError
		}
		WriteJSON(w, status, errorResponse{Error: errorBody{
			Code:    string(appErr.Kind),
			Message: appErr.Message,
			Fields:  appErr.Fields,
		}})
		return
	}

	slog.Error("erro interno", "method", r.Method, "path", r.URL.Path, "error", err)
	WriteJSON(w, http.StatusInternalServerError, errorResponse{Error: errorBody{
		Code:    "internal",
		Message: "Erro interno. Veja o log.",
	}})
}

const maxBodyBytes = 1 << 20 // 1 MB

// DecodeJSON decodifica o corpo da requisição em dst, limitando o tamanho e
// rejeitando campos desconhecidos.
func DecodeJSON(r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(nil, r.Body, maxBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return apperr.BadRequest("JSON inválido: " + err.Error())
	}
	return nil
}

// PathID lê o parâmetro de rota name como um int64 > 0.
func PathID(r *http.Request, name string) (int64, error) {
	raw := r.PathValue(name)
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || id <= 0 {
		return 0, apperr.BadRequest("id inválido")
	}
	return id, nil
}
