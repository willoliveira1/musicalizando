package logging

import (
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"
)

func setupAndLog(t *testing.T, dev bool) string {
	t.Helper()
	dir := t.TempDir()
	previous := slog.Default()
	t.Cleanup(func() { slog.SetDefault(previous) })

	_, closer, err := Setup(dir, dev)
	if err != nil {
		t.Fatalf("Setup: %v", err)
	}
	slog.Debug("linha de debug")
	slog.Info("linha de info")
	closer.Close()

	data, err := os.ReadFile(filepath.Join(dir, FileName(time.Now())))
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	return string(data)
}

func TestSetupProductionSkipsDebug(t *testing.T) {
	out := setupAndLog(t, false)
	if strings.Contains(out, "linha de debug") {
		t.Errorf("em produção o debug não deveria ser gravado:\n%s", out)
	}
	if !strings.Contains(out, "linha de info") {
		t.Errorf("info deveria ser gravado:\n%s", out)
	}
}

func TestSetupDevWritesDebug(t *testing.T) {
	out := setupAndLog(t, true)
	if !strings.Contains(out, "linha de debug") || !strings.Contains(out, "linha de info") {
		t.Errorf("em desenvolvimento debug e info deveriam ser gravados:\n%s", out)
	}
}

func TestEveryLineHasRunID(t *testing.T) {
	out := setupAndLog(t, true)
	run := regexp.MustCompile(`run=[0-9a-f]{8}`)
	for _, line := range strings.Split(strings.TrimSpace(out), "\n") {
		if !run.MatchString(line) {
			t.Errorf("linha sem run=: %s", line)
		}
	}
}
