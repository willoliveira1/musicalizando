// Package logging configura o logger da aplicação (arquivo, com rotação diária simples).
package logging

import (
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const maxAgeDays = 14

// Setup abre (ou cria) o arquivo de log do dia em logsDir, define o logger padrão
// e devolve o logger e um io.Closer para fechar o arquivo no encerramento da aplicação.
func Setup(logsDir string, alsoStdout bool) (*slog.Logger, io.Closer, error) {
	cleanOldLogs(logsDir)

	fileName := fmt.Sprintf("app-%s.log", time.Now().Format("2006-01-02"))
	file, err := os.OpenFile(filepath.Join(logsDir, fileName), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return nil, nil, err
	}

	var writer io.Writer = file
	if alsoStdout {
		writer = io.MultiWriter(file, os.Stdout)
	}

	handler := slog.NewTextHandler(writer, &slog.HandlerOptions{Level: slog.LevelInfo})
	logger := slog.New(handler)
	slog.SetDefault(logger)

	return logger, file, nil
}

func cleanOldLogs(logsDir string) {
	entries, err := os.ReadDir(logsDir)
	if err != nil {
		return
	}

	cutoff := time.Now().AddDate(0, 0, -maxAgeDays)
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		if !strings.HasPrefix(name, "app-") || !strings.HasSuffix(name, ".log") {
			continue
		}
		dateStr := strings.TrimSuffix(strings.TrimPrefix(name, "app-"), ".log")
		date, err := time.Parse("2006-01-02", dateStr)
		if err != nil {
			continue
		}
		if date.Before(cutoff) {
			_ = os.Remove(filepath.Join(logsDir, name))
		}
	}
}
