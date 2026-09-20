package api

import (
	"net/http"

	"agrega-musicas/internal/apperr"
)

// Module é implementado pelos handlers de cada domínio.
type Module interface{ Register(mux *http.ServeMux) }

func NewRouter(observer WriteObserver, dataDir string, modules ...Module) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/health", handleHealth(dataDir))
	for _, m := range modules {
		m.Register(mux)
	}
	mux.HandleFunc("/api/", handleNotFound)

	var handler http.Handler = mux
	handler = MarkDirtyOnWrite(observer)(handler)
	handler = RequestLogger(handler)
	handler = Recoverer(handler)
	return handler
}

func handleNotFound(w http.ResponseWriter, r *http.Request) {
	WriteError(w, r, apperr.NotFound("Rota não encontrada"))
}
