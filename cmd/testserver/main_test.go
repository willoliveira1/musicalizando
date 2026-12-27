package main

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

func count(t *testing.T, inst *instance, table string) int {
	t.Helper()
	var n int
	if err := inst.sqlDB.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// O reset copia o banco-modelo (Etapa 32): o dicionário de acordes vem pronto
// e nada do teste anterior sobra.
func TestResetCopiesTemplate(t *testing.T) {
	ts, err := newTestServer(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(ts.closeAll)

	inst, err := ts.instanceFor("1", "")
	if err != nil {
		t.Fatal(err)
	}
	formas := count(t, inst, "chord_shapes")
	if formas < 1000 {
		t.Fatalf("o banco copiado tem %d formas de acorde; o dicionário devia vir pronto", formas)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/songs", strings.NewReader(`{"title":"Música de teste","artist":"Alguém","links":[{"url":"https://www.cifraclub.com.br/alguem/musica/"}]}`))
	req.Header.Set(TenantHeader, "1")
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	ts.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/songs = %d %s", rec.Code, rec.Body)
	}
	if count(t, inst, "songs") != 1 {
		t.Fatal("a música não foi gravada")
	}

	inicio := time.Now()
	if _, err := ts.resetTenant("1"); err != nil {
		t.Fatal(err)
	}
	t.Logf("reset em %s", time.Since(inicio).Round(time.Millisecond))

	inst, _ = ts.instanceFor("1", "")
	if n := count(t, inst, "songs"); n != 0 {
		t.Errorf("sobraram %d músicas depois do reset", n)
	}
	if n := count(t, inst, "chord_shapes"); n != formas {
		t.Errorf("depois do reset: %d formas; antes: %d", n, formas)
	}
}

// Inquilinos diferentes resetam ao mesmo tempo, cada um com o seu banco.
func TestResetsInParallel(t *testing.T) {
	ts, err := newTestServer(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(ts.closeAll)
	var wg sync.WaitGroup
	errs := make(chan error, 4)
	for _, tenant := range []string{"0", "1", "2", "3"} {
		wg.Add(1)
		go func(tenant string) {
			defer wg.Done()
			for i := 0; i < 3; i++ {
				if _, err := ts.resetTenant(tenant); err != nil {
					errs <- err
					return
				}
			}
		}(tenant)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Error(err)
	}
}

// Salvamento atrasado de um teste que já acabou não entra no banco do teste
// seguinte (Etapa 32).
func TestStaleEpochIsRejected(t *testing.T) {
	ts, err := newTestServer(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(ts.closeAll)

	post := func(epoch int) int {
		body := `{"title":"Música","artist":"Alguém","links":[{"url":"https://www.cifraclub.com.br/alguem/musica/"}]}`
		req := httptest.NewRequest(http.MethodPost, "/api/songs", strings.NewReader(body))
		req.Header.Set(TenantHeader, "2")
		req.Header.Set(EpochHeader, strconv.Itoa(epoch))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		ts.ServeHTTP(rec, req)
		return rec.Code
	}

	primeiro, err := ts.resetTenant("2")
	if err != nil {
		t.Fatal(err)
	}
	if code := post(primeiro); code != http.StatusCreated {
		t.Fatalf("época atual: %d", code)
	}

	segundo, err := ts.resetTenant("2")
	if err != nil || segundo != primeiro+1 {
		t.Fatalf("época depois do reset = %d, %v", segundo, err)
	}
	if code := post(primeiro); code != http.StatusGone {
		t.Fatalf("época antiga: %d; want 410", code)
	}
	inst, _ := ts.instanceFor("2", "")
	if n := count(t, inst, "songs"); n != 0 {
		t.Errorf("a requisição antiga gravou %d música(s) no banco novo", n)
	}
}
