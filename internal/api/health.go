package api

import (
	"net/http"
	"time"

	"agrega-musicas/internal/version"
)

type healthResponse struct {
	Status  string `json:"status"`
	Version string `json:"version"`
	Time    string `json:"time"`
	DataDir string `json:"dataDir"` // onde ficam banco, logs e temporários
}

func handleHealth(dataDir string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, http.StatusOK, healthResponse{
			Status:  "ok",
			Version: version.Version,
			Time:    time.Now().UTC().Format(time.RFC3339),
			DataDir: dataDir,
		})
	}
}
