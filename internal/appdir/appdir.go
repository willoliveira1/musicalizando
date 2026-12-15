// Package appdir resolve as pastas de dados da aplicação (banco, logs, temporários).
package appdir

import (
	"os"
	"path/filepath"
)

// DataDir devolve a pasta de dados da aplicação, criando-a se necessário.
// Se MUSICALIZANDO_DATA_DIR estiver definida, ela é usada (testes e testserver).
func DataDir() (string, error) {
	if dir := os.Getenv("MUSICALIZANDO_DATA_DIR"); dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return "", err
		}
		return dir, nil
	}

	configDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}

	dir := filepath.Join(configDir, dirName)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return dir, nil
}

// DBPath devolve o caminho do arquivo do banco de dados dentro de dataDir.
func DBPath(dataDir string) string {
	return filepath.Join(dataDir, "data.db")
}

// LogsDir devolve a pasta de logs dentro de dataDir, criando-a se necessário.
func LogsDir(dataDir string) string {
	dir := filepath.Join(dataDir, "logs")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

// TmpDir devolve a pasta de temporários dentro de dataDir, criando-a se necessário.
func TmpDir(dataDir string) string {
	dir := filepath.Join(dataDir, "tmp")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}
