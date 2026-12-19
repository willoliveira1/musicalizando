package update

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"musicalizando/internal/apperr"
)

// O caminho inteiro, com executáveis de verdade: verifica, monta pelo patch,
// roda o --self-test e troca.
func TestApplyByPatch(t *testing.T) {
	v15, v16 := fakeExe(t, "1.15.0"), fakeExe(t, "1.16.0")
	src := newFakeSource()
	p := src.publish(t, "1.15.0", v15, nil, false)
	src.publish(t, "1.16.0", v16, p, false)

	exePath := installDir(t, v15)
	svc := NewService(Config{Source: src, ExePath: exePath, Current: "1.15.0", CanApply: true})

	res := svc.Check(context.Background())
	if res.Status != StatusAvailable || res.Latest != "1.16.0" || res.Mode != ModePatch {
		t.Fatalf("Check = %+v", res)
	}
	if len(res.Releases) != 1 || res.Releases[0].Changes[0] != "Novidade da 1.16.0" {
		t.Errorf("novidades = %+v", res.Releases)
	}

	if err := svc.Apply(context.Background()); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	got, _ := os.ReadFile(exePath)
	if !bytes.Equal(got, v16) {
		t.Fatal("o .exe instalado não é o da 1.16.0")
	}
	if src.fetchedURL("https://example.test/1.16.0/" + ExeAsset) {
		t.Error("baixou o .exe inteiro, mas o patch servia")
	}
	if _, err := os.Stat(sidePath(exePath, oldSuffix)); err != nil {
		t.Errorf("o antigo devia ficar até a limpeza: %v", err)
	}
	if _, err := os.Stat(sidePath(exePath, newSuffix)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("sobrou o -novo.exe: %v", err)
	}
}

// Patch corrompido é exceção, não erro: cai para o .exe inteiro sozinho.
func TestApplyFallsBackWhenPatchBreaks(t *testing.T) {
	v15, v16 := fakeExe(t, "1.15.0"), fakeExe(t, "1.16.0")
	src := newFakeSource()
	p := src.publish(t, "1.15.0", v15, nil, false)
	src.publish(t, "1.16.0", v16, p, false)

	exePath := installDir(t, v15)
	svc := NewService(Config{Source: src, ExePath: exePath, Current: "1.15.0", CanApply: true})
	if res := svc.Check(context.Background()); res.Mode != ModePatch {
		t.Fatalf("Check = %+v", res)
	}

	// O patch some do servidor depois da verificação.
	delete(src.files, "https://example.test/1.16.0/"+PatchAsset(mustVersion(t, "1.15.0"), mustVersion(t, "1.16.0")))

	if err := svc.Apply(context.Background()); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	got, _ := os.ReadFile(exePath)
	if !bytes.Equal(got, v16) {
		t.Fatal("o .exe instalado não é o da 1.16.0")
	}
	if !src.fetchedURL("https://example.test/1.16.0/" + ExeAsset) {
		t.Error("não baixou o .exe inteiro")
	}
}

// Nas falhas, o .exe em uso fica intacto e não sobra arquivo de trabalho.
func TestApplyFailuresKeepCurrentExe(t *testing.T) {
	v15 := fakeExe(t, "1.15.0")

	cases := map[string]struct {
		exe  []byte // o que a release 1.16.0 publica
		mess func(src *fakeSource)
		want string
	}{
		".exe corrompido no download": {
			exe: fakeExe(t, "1.16.0"),
			mess: func(src *fakeSource) {
				src.files["https://example.test/1.16.0/"+ExeAsset] = []byte("corrompido")
			},
			want: "corrompido",
		},
		"Windows não deixa rodar": {
			exe:  []byte(strings.Repeat("não é um executável ", 1000)),
			want: "bloqueou",
		},
		".exe diz ser outra versão": {
			exe:  fakeExe(t, "9.9.9"),
			want: "respondeu",
		},
	}
	for nome, c := range cases {
		t.Run(nome, func(t *testing.T) {
			src := newFakeSource()
			src.publish(t, "1.15.0", v15, nil, false)
			src.publish(t, "1.16.0", c.exe, nil, false) // sem patch: vai inteiro
			exePath := installDir(t, v15)
			svc := NewService(Config{Source: src, ExePath: exePath, Current: "1.15.0", CanApply: true})
			svc.Check(context.Background())
			if c.mess != nil {
				c.mess(src)
			}

			err := svc.Apply(context.Background())
			var appErr *apperr.Error
			if !errors.As(err, &appErr) || !strings.Contains(appErr.Message, c.want) {
				t.Fatalf("err = %v; want apperr com %q", err, c.want)
			}
			got, _ := os.ReadFile(exePath)
			if !bytes.Equal(got, v15) {
				t.Fatal("o .exe em uso foi alterado")
			}
			entries, _ := os.ReadDir(filepath.Dir(exePath))
			if len(entries) != 1 {
				t.Errorf("sobraram arquivos na pasta: %v", entries)
			}
		})
	}
}

func TestApplyRefusals(t *testing.T) {
	src := newFakeSource()
	p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
	src.publish(t, "1.16.0", exeBytes("1.16.0"), p, false)

	dev := NewService(Config{Source: src, ExePath: installDir(t, exeBytes("1.15.0")), Current: "1.15.0", CanApply: false})
	dev.Check(context.Background())
	if err := dev.Apply(context.Background()); err == nil || !strings.Contains(err.Error(), "desenvolvimento") {
		t.Errorf("dev: err = %v", err)
	}

	emDia := NewService(Config{Source: src, ExePath: installDir(t, exeBytes("1.16.0")), Current: "1.16.0", CanApply: true})
	emDia.Check(context.Background())
	if err := emDia.Apply(context.Background()); err == nil || !strings.Contains(err.Error(), "Nenhuma atualização") {
		t.Errorf("em dia: err = %v", err)
	}
}

func TestStatusBeforeAndAfterCheck(t *testing.T) {
	src := newFakeSource()
	src.err = &ErrNetwork{"Sem conexão com o GitHub."}
	svc := NewService(Config{Source: src, Current: "1.15.0"})

	if st := svc.Status(); st.Status != StatusChecking || st.Current != "1.15.0" {
		t.Fatalf("antes = %+v", st)
	}
	res := svc.Check(context.Background())
	if res.Status != StatusError || res.Message != "Sem conexão com o GitHub." {
		t.Fatalf("Check = %+v", res)
	}
	if svc.Status().Status != StatusError {
		t.Error("o resultado não ficou guardado")
	}
}

func TestCleanupLeftovers(t *testing.T) {
	exePath := installDir(t, []byte("em uso"))
	dir := filepath.Dir(exePath)
	for _, name := range []string{"musicalizando-antigo.exe", "musicalizando-novo.exe", "uninstall.exe", "outro.txt"} {
		os.WriteFile(filepath.Join(dir, name), []byte("x"), 0o644)
	}

	CleanupLeftovers(exePath, time.Second)

	entries, _ := os.ReadDir(dir)
	var nomes []string
	for _, e := range entries {
		nomes = append(nomes, e.Name())
	}
	if strings.Join(nomes, ",") != "musicalizando.exe,outro.txt,uninstall.exe" {
		t.Errorf("ficaram %v", nomes)
	}
}

func TestHandler(t *testing.T) {
	v15, v16 := fakeExe(t, "1.15.0"), fakeExe(t, "1.16.0")
	src := newFakeSource()
	p := src.publish(t, "1.15.0", v15, nil, false)
	src.publish(t, "1.16.0", v16, p, false)

	svc := NewService(Config{Source: src, ExePath: installDir(t, v15), Current: "1.15.0", CanApply: true})
	h := NewHandler(svc, func() error { return nil })
	reiniciou := false
	h.restart = func() { reiniciou = true }
	mux := http.NewServeMux()
	h.Register(mux)

	do := func(method, path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
		return rec
	}

	if rec := do("GET", "/api/update"); rec.Code != 200 || !strings.Contains(rec.Body.String(), `"status":"checking"`) {
		t.Errorf("GET = %d %s", rec.Code, rec.Body)
	}
	if rec := do("POST", "/api/update/check"); rec.Code != 200 || !strings.Contains(rec.Body.String(), `"latest":"1.16.0"`) {
		t.Errorf("check = %d %s", rec.Code, rec.Body)
	}
	if rec := do("GET", "/api/update"); !strings.Contains(rec.Body.String(), `"status":"available"`) {
		t.Errorf("GET depois do check = %s", rec.Body)
	}
	if rec := do("POST", "/api/update/apply"); rec.Code != 200 || !reiniciou {
		t.Errorf("apply = %d %s, reiniciou = %v", rec.Code, rec.Body, reiniciou)
	}

	// Sem nada para aplicar: 409, e não reinicia.
	reiniciou = false
	h2 := NewHandler(NewService(Config{Current: "1.15.0", CanApply: true}), nil)
	h2.restart = func() { reiniciou = true }
	mux2 := http.NewServeMux()
	h2.Register(mux2)
	rec := httptest.NewRecorder()
	mux2.ServeHTTP(rec, httptest.NewRequest("POST", "/api/update/apply", nil))
	if rec.Code != http.StatusConflict || reiniciou {
		t.Errorf("apply sem plano = %d, reiniciou = %v", rec.Code, reiniciou)
	}
}
