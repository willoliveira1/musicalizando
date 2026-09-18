// Package logging configura o logger da aplicação (arquivo, com rotação diária simples).
package logging

import (
	"crypto/rand"
	"encoding/hex"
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
// Com dev, o nível é Debug e o log também vai para o terminal; senão, Info.
// Toda linha leva run=, um identificador desta execução do app.
func Setup(logsDir string, dev bool) (*slog.Logger, io.Closer, error) {
	cleanOldLogs(logsDir)

	fileName := FileName(time.Now())
	file, err := os.OpenFile(filepath.Join(logsDir, fileName), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return nil, nil, err
	}

	var writer io.Writer = file
	if dev {
		writer = io.MultiWriter(file, os.Stdout)
	}

	level := slog.LevelInfo
	if dev {
		level = slog.LevelDebug
	}
	handler := slog.NewTextHandler(writer, &slog.HandlerOptions{Level: level})
	logger := slog.New(handler).With("run", newRunID())
	slog.SetDefault(logger)

	return logger, file, nil
}

// newRunID devolve 8 caracteres hexadecimais aleatórios.
func newRunID() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// FileName devolve o nome do arquivo de log do dia t.
func FileName(t time.Time) string {
	return fmt.Sprintf("app-%s.log", t.Format("2006-01-02"))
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
