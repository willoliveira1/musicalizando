package update

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"musicalizando/internal/update/delta"
)

// fakeSource é um GitHub em memória: releases e arquivos por URL.
type fakeSource struct {
	mu       sync.Mutex
	releases []Release
	files    map[string][]byte
	fetched  []string
	err      error
}

func newFakeSource() *fakeSource { return &fakeSource{files: map[string][]byte{}} }

func (f *fakeSource) Releases(context.Context) ([]Release, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.releases, nil
}

func (f *fakeSource) Fetch(_ context.Context, url string, max int64) ([]byte, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.fetched = append(f.fetched, url)
	data, ok := f.files[url]
	if !ok {
		return nil, &ErrNetwork{"não encontrado: " + url}
	}
	if int64(len(data)) > max {
		return nil, errors.New("grande demais")
	}
	return data, nil
}

func (f *fakeSource) fetchedURL(url string) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, u := range f.fetched {
		if u == url {
			return true
		}
	}
	return false
}

// publish põe uma release no fakeSource, como o publicar.ps1 faria: o .exe,
// o manifesto e, se prev não for nil, o patch a partir dela.
type published struct {
	version Version
	exe     []byte
}

func (f *fakeSource) publish(t *testing.T, v string, exe []byte, prev *published, fullOnly bool) *published {
	t.Helper()
	ver, err := ParseVersion(v)
	if err != nil {
		t.Fatal(err)
	}
	base := "https://example.test/" + ver.String() + "/"
	rel := Release{
		Version:     ver,
		Notes:       "## " + ver.String() + " — 2026-12-19\n\n- Novidade da " + ver.String() + "\n",
		PublishedAt: "2026-12-19T10:00:00Z",
		Assets:      map[string]Asset{},
	}
	m := Manifest{
		Version:  ver.String(),
		Exe:      FileInfo{Name: ExeAsset, SHA256: sha256Hex(exe), Size: int64(len(exe))},
		FullOnly: fullOnly,
	}
	f.files[base+ExeAsset] = exe
	rel.Assets[ExeAsset] = Asset{URL: base + ExeAsset, Size: int64(len(exe))}

	if prev != nil {
		patch, err := delta.Diff(prev.exe, exe)
		if err != nil {
			t.Fatal(err)
		}
		name := PatchAsset(prev.version, ver)
		f.files[base+name] = patch
		rel.Assets[name] = Asset{URL: base + name, Size: int64(len(patch))}
		m.Patch = &PatchInfo{
			From: prev.version.String(), FromSHA256: sha256Hex(prev.exe),
			Name: name, SHA256: sha256Hex(patch), Size: int64(len(patch)),
		}
	}

	data, _ := json.Marshal(m)
	f.files[base+ManifestAsset(ver)] = data
	rel.Assets[ManifestAsset(ver)] = Asset{URL: base + ManifestAsset(ver), Size: int64(len(data))}
	f.releases = append(f.releases, rel)
	return &published{version: ver, exe: exe}
}

// Executáveis mínimos que respondem ao --self-test como o app de verdade,
// compilados uma vez por execução dos testes.
var (
	fakeExeOnce sync.Once
	fakeExeDir  string
	fakeExeErr  error
)

const fakeMain = `package main

import (
	"fmt"
	"os"
)

var version = "0.0.0"

func main() {
	if len(os.Args) > 1 && os.Args[1] == "--self-test" {
		fmt.Println("musicalizando " + version)
	}
}
`

// fakeExe devolve os bytes de um .exe que diz ser a versão v.
func fakeExe(t *testing.T, v string) []byte {
	t.Helper()
	fakeExeOnce.Do(func() {
		fakeExeDir, fakeExeErr = os.MkdirTemp("", "musicalizando-update-test")
		if fakeExeErr != nil {
			return
		}
		fakeExeErr = os.WriteFile(filepath.Join(fakeExeDir, "main.go"), []byte(fakeMain), 0o644)
		if fakeExeErr == nil {
			fakeExeErr = os.WriteFile(filepath.Join(fakeExeDir, "go.mod"), []byte("module fakeapp\n\ngo 1.27\n"), 0o644)
		}
	})
	if fakeExeErr != nil {
		t.Fatal(fakeExeErr)
	}

	out := filepath.Join(fakeExeDir, "app-"+v+".exe")
	if _, err := os.Stat(out); err != nil {
		cmd := exec.Command("go", "build", "-trimpath", "-ldflags=-w -s -X main.version="+v, "-o", out, ".")
		cmd.Dir = fakeExeDir
		cmd.Env = append(os.Environ(), "GOFLAGS=", "GOWORK=off")
		if msg, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("compilar o .exe falso %s: %v\n%s", v, err, msg)
		}
	}
	data, err := os.ReadFile(out)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

// installDir cria uma "pasta do programa" com o .exe da versão atual.
func installDir(t *testing.T, exe []byte) string {
	t.Helper()
	dir := t.TempDir()
	path := filepath.Join(dir, "musicalizando.exe")
	if err := os.WriteFile(path, exe, 0o755); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestMain(m *testing.M) {
	// Processo auxiliar do restart_test.go: o próprio binário de teste dorme e sai.
	if d := os.Getenv("UPDATE_TEST_SLEEP"); d != "" {
		dur, _ := time.ParseDuration(d)
		time.Sleep(dur)
		os.Exit(0)
	}
	code := m.Run()
	if fakeExeDir != "" {
		os.RemoveAll(fakeExeDir)
	}
	os.Exit(code)
}
