package update

import (
	"context"
	"errors"
	"strings"
	"testing"
)

// exeBytes faz "executáveis" de mentira para o plano, que não roda nada.
func exeBytes(v string) []byte {
	return []byte(strings.Repeat("conteúdo do exe comum a todas as versões ", 200) + v)
}

func mustVersion(t *testing.T, s string) Version {
	t.Helper()
	v, err := ParseVersion(s)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func TestPlanUpToDate(t *testing.T) {
	src := newFakeSource()
	p := src.publish(t, "1.14.0", exeBytes("1.14.0"), nil, false)
	src.publish(t, "1.15.0", exeBytes("1.15.0"), p, false)

	plan, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), sha256Hex(exeBytes("1.15.0")))
	if err != nil || plan != nil {
		t.Fatalf("plan = %+v, err = %v; want nil, nil", plan, err)
	}

	// Versão em uso mais nova que a publicada (build local à frente): em dia.
	plan, err = BuildPlan(context.Background(), src, mustVersion(t, "1.16.0"), "x")
	if err != nil || plan != nil {
		t.Fatalf("à frente: plan = %+v, err = %v", plan, err)
	}

	// Sem release nenhuma.
	plan, err = BuildPlan(context.Background(), newFakeSource(), mustVersion(t, "1.15.0"), "x")
	if err != nil || plan != nil {
		t.Fatalf("vazio: plan = %+v, err = %v", plan, err)
	}
}

func TestPlanOnePatch(t *testing.T) {
	src := newFakeSource()
	p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
	src.publish(t, "1.16.0", exeBytes("1.16.0"), p, false)

	plan, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), sha256Hex(exeBytes("1.15.0")))
	if err != nil {
		t.Fatal(err)
	}
	if plan.Mode != ModePatch || len(plan.Patches) != 1 || plan.Latest.String() != "1.16.0" {
		t.Fatalf("plan = %+v", plan)
	}
	if plan.DownloadSize != plan.Patches[0].Size || plan.DownloadSize >= int64(len(exeBytes("1.16.0"))) {
		t.Errorf("DownloadSize = %d; o patch devia ser menor que o .exe", plan.DownloadSize)
	}
	if plan.Full.SHA256 != sha256Hex(exeBytes("1.16.0")) {
		t.Error("o .exe inteiro de reserva não aponta para a 1.16.0")
	}
}

func TestPlanChainOfPatches(t *testing.T) {
	src := newFakeSource()
	p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
	p = src.publish(t, "1.16.0", exeBytes("1.16.0"), p, false)
	p = src.publish(t, "1.17.0", exeBytes("1.17.0"), p, false)
	src.publish(t, "1.18.0", exeBytes("1.18.0"), p, false)

	plan, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), sha256Hex(exeBytes("1.15.0")))
	if err != nil {
		t.Fatal(err)
	}
	if plan.Mode != ModePatch || len(plan.Patches) != 3 {
		t.Fatalf("mode = %s, patches = %d; want patch, 3", plan.Mode, len(plan.Patches))
	}
	for i, want := range []string{"1.16.0", "1.17.0", "1.18.0"} {
		if plan.Patches[i].To.String() != want {
			t.Errorf("patch %d vai para %s; want %s", i, plan.Patches[i].To, want)
		}
	}
	// Novidades da mais nova para a mais velha.
	if len(plan.Newer) != 3 || plan.Newer[0].Version.String() != "1.18.0" {
		t.Errorf("Newer = %v", plan.Newer)
	}
}

func TestPlanFallsBackToFull(t *testing.T) {
	cases := map[string]func(t *testing.T, src *fakeSource){
		"elo faltando": func(t *testing.T, src *fakeSource) {
			p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
			p = src.publish(t, "1.16.0", exeBytes("1.16.0"), nil, false) // sem patch
			src.publish(t, "1.17.0", exeBytes("1.17.0"), p, false)
			_ = p
		},
		"fullOnly no meio": func(t *testing.T, src *fakeSource) {
			p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
			p = src.publish(t, "1.16.0", exeBytes("1.16.0"), p, true)
			src.publish(t, "1.17.0", exeBytes("1.17.0"), p, false)
		},
		"patch partindo de outra versão": func(t *testing.T, src *fakeSource) {
			src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
			velho := &published{version: mustVersion(t, "1.13.0"), exe: exeBytes("1.13.0")}
			src.publish(t, "1.17.0", exeBytes("1.17.0"), velho, false)
		},
	}
	for nome, setup := range cases {
		t.Run(nome, func(t *testing.T) {
			src := newFakeSource()
			setup(t, src)
			plan, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), sha256Hex(exeBytes("1.15.0")))
			if err != nil {
				t.Fatal(err)
			}
			if plan.Mode != ModeFull || plan.FallbackReason == "" || plan.Latest.String() != "1.17.0" {
				t.Fatalf("plan = %+v; want full com motivo", plan)
			}
			if plan.DownloadSize != int64(len(exeBytes("1.17.0"))) {
				t.Errorf("DownloadSize = %d; want o tamanho do .exe", plan.DownloadSize)
			}
		})
	}

	t.Run(".exe em uso diferente do publicado", func(t *testing.T) {
		src := newFakeSource()
		p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
		src.publish(t, "1.16.0", exeBytes("1.16.0"), p, false)
		plan, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), sha256Hex([]byte("compilado na máquina")))
		if err != nil || plan.Mode != ModeFull {
			t.Fatalf("plan = %+v, err = %v; want full", plan, err)
		}
	})
}

func TestPlanIgnoresIncompleteReleases(t *testing.T) {
	src := newFakeSource()
	p := src.publish(t, "1.15.0", exeBytes("1.15.0"), nil, false)
	p = src.publish(t, "1.16.0", exeBytes("1.16.0"), p, false)
	// A 1.17.0 saiu sem manifesto e a 1.18.0 sem o .exe: nenhuma conta.
	src.publish(t, "1.17.0", exeBytes("1.17.0"), p, false)
	delete(src.releases[2].Assets, ManifestAsset(mustVersion(t, "1.17.0")))
	src.publish(t, "1.18.0", exeBytes("1.18.0"), p, false)
	delete(src.releases[3].Assets, ExeAsset)

	plan, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), sha256Hex(exeBytes("1.15.0")))
	if err != nil {
		t.Fatal(err)
	}
	if plan.Latest.String() != "1.16.0" || plan.Mode != ModePatch {
		t.Fatalf("plan = %+v; want 1.16.0 por patch", plan)
	}
}

func TestPlanSourceError(t *testing.T) {
	src := newFakeSource()
	src.err = &ErrNetwork{"sem rede"}
	_, err := BuildPlan(context.Background(), src, mustVersion(t, "1.15.0"), "x")
	var netErr *ErrNetwork
	if !errors.As(err, &netErr) {
		t.Fatalf("err = %v; want ErrNetwork", err)
	}
}
