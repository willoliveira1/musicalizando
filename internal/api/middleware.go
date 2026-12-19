package api

import (
	"log/slog"
	"net/http"
	"runtime/debug"
	"strings"
	"time"
)

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (rec *statusRecorder) WriteHeader(status int) {
	rec.status = status
	rec.ResponseWriter.WriteHeader(status)
}

// Recoverer captura panics nos handlers e responde 500 no formato padrão.
func Recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				slog.Error("panic", "method", r.Method, "path", r.URL.Path, "recover", rec, "stack", string(debug.Stack()))
				WriteJSON(w, http.StatusInternalServerError, errorResponse{Error: errorBody{
					Code:    "internal",
					Message: "Erro interno. Veja o log.",
				}})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// logsPath recebe os logs da tela (internal/clientlog). Não gera linha "api"
// (cada envio viraria uma linha a mais) nem marca o banco como alterado.
const logsPath = "/api/logs"

// siteWindowsPath posiciona as janelas dos sites bloqueados (Etapa 14): é
// chamada a cada troca de aba, então também fica fora do log e do backup.
const siteWindowsPath = "/api/site-windows"

// RequestLogger loga cada requisição com método, caminho, status e duração.
func RequestLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == logsPath || r.URL.Path == siteWindowsPath {
			next.ServeHTTP(w, r)
			return
		}
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		slog.Info("api", "method", r.Method, "path", r.URL.Path, "status", rec.status, "duration", time.Since(start))
	})
}

// WriteObserver é notificado a cada escrita bem-sucedida pela API, para
// disparar o backup automático (internal/backup).
type WriteObserver interface{ MarkDirty() }

// MarkDirtyOnWrite chama observer.MarkDirty() depois de qualquer requisição
// que não seja GET e tenha respondido com sucesso (status < 400), exceto as
// dos endpoints de backup e desktop, o estado da interface (trocar de aba
// não deve gerar backup) e os logs da tela.
func MarkDirtyOnWrite(observer WriteObserver) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)
			if r.Method != http.MethodGet && rec.status < 400 && !skipsDirty(r.URL.Path) {
				observer.MarkDirty()
			}
		})
	}
}

func skipsDirty(path string) bool {
	return strings.HasPrefix(path, "/api/backup") ||
		strings.HasPrefix(path, "/api/desktop") ||
		strings.HasPrefix(path, "/api/update") ||
		path == "/api/ui-state" ||
		path == logsPath ||
		path == siteWindowsPath
}
