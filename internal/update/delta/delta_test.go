package delta

import (
	"bytes"
	"errors"
	"math/rand"
	"os"
	"testing"
	"time"
)

func randomBytes(seed int64, n int) []byte {
	b := make([]byte, n)
	rand.New(rand.NewSource(seed)).Read(b)
	return b
}

func roundTrip(t *testing.T, oldData, newData []byte) []byte {
	t.Helper()
	patch, err := Diff(oldData, newData)
	if err != nil {
		t.Fatalf("Diff: %v", err)
	}
	got, err := Apply(oldData, patch)
	if err != nil {
		t.Fatalf("Apply: %v", err)
	}
	if !bytes.Equal(got, newData) {
		t.Fatalf("Apply montou %d bytes diferentes do esperado (%d)", len(got), len(newData))
	}
	return patch
}

func TestRoundTrip(t *testing.T) {
	base := randomBytes(1, 200_000)

	inserido := append(append(append([]byte{}, base[:100_000]...), []byte("trecho novo no meio")...), base[100_000:]...)

	alterado := append([]byte{}, base...)
	// Mudanças pequenas espalhadas, como endereços que se deslocam num .exe.
	for p := 1000; p < len(alterado); p += 5000 {
		alterado[p] ^= 0xFF
		alterado[p+1] ^= 0x0F
	}

	movido := append(append([]byte{}, base[150_000:]...), base[:150_000]...)

	cases := map[string]struct{ old, new []byte }{
		"iguais":                {base, base},
		"ambos vazios":          {nil, nil},
		"antigo vazio":          {nil, base[:5000]},
		"novo vazio":            {base, nil},
		"menores que um bloco":  {[]byte("abc"), []byte("abd")},
		"totalmente diferentes": {base[:50_000], randomBytes(2, 50_000)},
		"inserção no meio":      {base, inserido},
		"bytes alterados":       {base, alterado},
		"pedaços trocados":      {base, movido},
		"final cortado":         {base, base[:123_457]},
	}
	for nome, c := range cases {
		t.Run(nome, func(t *testing.T) { roundTrip(t, c.old, c.new) })
	}
}

// O patch de arquivos quase iguais tem de ser muito menor que o arquivo: é
// toda a razão de existir.
func TestPatchSmallForSmallChanges(t *testing.T) {
	base := randomBytes(3, 1_000_000)
	novo := append([]byte{}, base...)
	for p := 10_000; p < len(novo); p += 50_000 {
		novo[p]++
	}
	novo = append(novo[:500_000], append([]byte("inserção de algumas dezenas de bytes aqui"), novo[500_000:]...)...)

	patch := roundTrip(t, base, novo)
	if len(patch) > 5_000 {
		t.Errorf("patch de %d bytes para ~20 bytes mudados num arquivo de 1 MB", len(patch))
	}
}

func TestApplyRejectsBadPatches(t *testing.T) {
	oldData := randomBytes(4, 50_000)
	newData := append(append([]byte{}, oldData[:20_000]...), randomBytes(5, 30_000)...)
	patch, err := Diff(oldData, newData)
	if err != nil {
		t.Fatal(err)
	}

	if _, err := Apply(oldData[:len(oldData)-1], patch); !errors.Is(err, ErrWrongBase) {
		t.Errorf("antigo de outro tamanho: err = %v; want ErrWrongBase", err)
	}

	ruins := map[string][]byte{
		"vazio":            nil,
		"outra assinatura": append([]byte("NOTPATCH"), patch[8:]...),
		"outra versão":     append(append([]byte("MUSPATCH"), 99), patch[9:]...),
		"truncado":         patch[:len(patch)/2],
		"só o cabeçalho":   patch[:12],
	}
	for nome, p := range ruins {
		if _, err := Apply(oldData, p); !errors.Is(err, ErrCorrupt) {
			t.Errorf("%s: err = %v; want ErrCorrupt", nome, err)
		}
	}

	// Lixo aleatório depois do cabeçalho não pode derrubar o programa.
	for seed := int64(0); seed < 200; seed++ {
		lixo := append(append([]byte{}, patch[:12]...), randomBytes(seed, 300)...)
		if _, err := Apply(oldData, lixo); err == nil {
			t.Fatalf("seed %d: lixo aceito como patch", seed)
		}
	}
}

// TestMedirExecutaveis mede o patch entre dois .exe de verdade. Só roda com as
// variáveis DELTA_OLD e DELTA_NEW apontando para eles:
//
//	DELTA_OLD=a.exe DELTA_NEW=b.exe go test ./internal/update/delta -run Medir -v
func TestMedirExecutaveis(t *testing.T) {
	oldPath, newPath := os.Getenv("DELTA_OLD"), os.Getenv("DELTA_NEW")
	if oldPath == "" || newPath == "" {
		t.Skip("sem DELTA_OLD e DELTA_NEW")
	}
	oldData, err := os.ReadFile(oldPath)
	if err != nil {
		t.Fatal(err)
	}
	newData, err := os.ReadFile(newPath)
	if err != nil {
		t.Fatal(err)
	}

	inicio := time.Now()
	patch := roundTrip(t, oldData, newData)
	t.Logf("antigo %.1f MB, novo %.1f MB, patch %.0f KB (%s)",
		float64(len(oldData))/(1<<20), float64(len(newData))/(1<<20), float64(len(patch))/1024, time.Since(inicio).Round(time.Millisecond))
}
