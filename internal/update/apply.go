package update

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"musicalizando/internal/update/delta"
)

// Nomes de trabalho ao lado do .exe. Terminam em .exe de propósito: o
// --self-test executa o novo, e o Windows decide como tratar o arquivo pela
// extensão.
const (
	newSuffix = "-novo.exe"
	oldSuffix = "-antigo.exe"
)

const (
	patchMax = 64 << 20
	exeMax   = 256 << 20
)

// SelfTestFlag faz o .exe imprimir "musicalizando <versão>" e sair, antes de
// abrir banco, janela ou servidor. É a prova de que o Windows deixa o .exe
// novo rodar (Smart App Control) antes de trocar o que está instalado.
const SelfTestFlag = "--self-test"

// SelfTestOutput é o que o --self-test imprime.
func SelfTestOutput(version string) string { return "musicalizando " + version }

// ErrBlocked: o Windows não deixou o .exe novo rodar.
var ErrBlocked = errors.New("o Windows bloqueou a versão nova")

func sidePath(exePath, suffix string) string {
	return strings.TrimSuffix(exePath, filepath.Ext(exePath)) + suffix
}

func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// FileSHA256 é o hash de um arquivo (o .exe em uso).
func FileSHA256(path string) (string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	return sha256Hex(data), nil
}

// assemble monta os bytes do .exe novo: pelos patches, ou pelo .exe inteiro se
// o plano mandar ou se qualquer patch falhar (exceção, não erro). Devolve o
// modo que acabou valendo.
func assemble(ctx context.Context, src Source, plan *Plan, exePath string) ([]byte, string, error) {
	if plan.Mode == ModePatch {
		data, err := assembleFromPatches(ctx, src, plan, exePath)
		if err == nil {
			return data, ModePatch, nil
		}
		slog.Warn("update: patch falhou, baixando o .exe inteiro", "reason", err.Error())
	} else {
		slog.Info("update: .exe inteiro", "reason", plan.FallbackReason)
	}

	data, err := src.Fetch(ctx, plan.Full.URL, exeMax)
	if err != nil {
		return nil, "", err
	}
	if sha256Hex(data) != plan.Full.SHA256 {
		return nil, "", fmt.Errorf("o .exe baixado veio corrompido (hash não confere)")
	}
	return data, ModeFull, nil
}

func assembleFromPatches(ctx context.Context, src Source, plan *Plan, exePath string) ([]byte, error) {
	cur, err := os.ReadFile(exePath)
	if err != nil {
		return nil, err
	}
	for _, step := range plan.Patches {
		if sha256Hex(cur) != step.FromSHA {
			return nil, fmt.Errorf("o .exe antes da %s não é o esperado", step.To)
		}
		patch, err := src.Fetch(ctx, step.URL, patchMax)
		if err != nil {
			return nil, fmt.Errorf("patch da %s: %w", step.To, err)
		}
		if sha256Hex(patch) != step.SHA256 {
			return nil, fmt.Errorf("o patch da %s veio corrompido", step.To)
		}
		next, err := delta.Apply(cur, patch)
		if err != nil {
			return nil, fmt.Errorf("patch da %s: %w", step.To, err)
		}
		if sha256Hex(next) != step.ToSHA {
			return nil, fmt.Errorf("o .exe montado da %s não confere", step.To)
		}
		cur = next
		slog.Info("update: patch aplicado", "to", step.To.String())
	}
	return cur, nil
}

// selfTest roda o .exe com --self-test e confere a versão que ele diz ser.
func selfTest(ctx context.Context, path string, want Version) error {
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()

	var out bytes.Buffer
	cmd := exec.CommandContext(ctx, path, SelfTestFlag)
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		slog.Error("update: self-test falhou", "path", path, "error", err)
		return ErrBlocked
	}
	if got := strings.TrimSpace(out.String()); got != SelfTestOutput(want.String()) {
		slog.Error("update: self-test respondeu outra versão", "got", got, "want", want.String())
		return fmt.Errorf("a versão nova respondeu %q, esperava %s", got, want)
	}
	return nil
}

// install grava o .exe novo ao lado do atual, prova que ele abre e troca os
// dois por renomeação (o Windows não deixa sobrescrever um .exe em execução,
// mas deixa renomear). Qualquer falha deixa o .exe atual no lugar.
func install(ctx context.Context, exePath string, data []byte, want Version) error {
	newPath := sidePath(exePath, newSuffix)
	oldPath := sidePath(exePath, oldSuffix)

	if err := os.WriteFile(newPath, data, 0o755); err != nil {
		return fmt.Errorf("não foi possível gravar a versão nova: %w", err)
	}
	if err := selfTest(ctx, newPath, want); err != nil {
		_ = os.Remove(newPath)
		return err
	}

	// Sobra de uma atualização anterior que ainda não foi limpa.
	if err := os.Remove(oldPath); err != nil && !errors.Is(err, os.ErrNotExist) {
		_ = os.Remove(newPath)
		return fmt.Errorf("a atualização anterior ainda não terminou de limpar; reinicie o app e tente de novo")
	}
	if err := os.Rename(exePath, oldPath); err != nil {
		_ = os.Remove(newPath)
		return fmt.Errorf("não foi possível trocar o executável: %w", err)
	}
	if err := os.Rename(newPath, exePath); err != nil {
		// Devolve o atual para o lugar.
		if back := os.Rename(oldPath, exePath); back != nil {
			slog.Error("update: falha ao desfazer a troca", "error", back)
		}
		_ = os.Remove(newPath)
		return fmt.Errorf("não foi possível trocar o executável: %w", err)
	}
	slog.Info("update: executável trocado", "version", want.String())
	return nil
}

// CleanupLeftovers apaga as sobras de uma atualização (o .exe antigo e um
// novo que não chegou a ser trocado). Logo depois do reinício o processo
// antigo ainda está fechando e segura o arquivo, por isso tenta de novo por um
// tempo; o que sobrar sai na próxima abertura.
func CleanupLeftovers(exePath string, wait time.Duration) {
	deadline := time.Now().Add(wait)
	for _, p := range []string{sidePath(exePath, oldSuffix), sidePath(exePath, newSuffix)} {
		for {
			err := os.Remove(p)
			if err == nil {
				slog.Info("update: sobra removida", "path", p)
				break
			}
			if errors.Is(err, os.ErrNotExist) || time.Now().After(deadline) {
				break
			}
			time.Sleep(500 * time.Millisecond)
		}
	}
}
