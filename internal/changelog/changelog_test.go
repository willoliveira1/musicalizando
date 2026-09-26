package changelog

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"agrega-musicas/internal/version"
)

func TestParse(t *testing.T) {
	releases := Parse(`# Novidades

Um parágrafo qualquer, que não é item.

## 1.4.0 — 2026-09-26

- Primeiro item.
- Segundo item.

## 1.3.0 — 2026-09-20

- Item da versão anterior.
`)

	if len(releases) != 2 {
		t.Fatalf("versões = %d, want 2: %+v", len(releases), releases)
	}
	if releases[0].Version != "1.4.0" || releases[0].Date != "2026-09-26" {
		t.Errorf("primeira versão = %+v", releases[0])
	}
	if len(releases[0].Changes) != 2 || releases[0].Changes[1] != "Segundo item." {
		t.Errorf("itens = %v", releases[0].Changes)
	}
	if releases[1].Version != "1.3.0" || len(releases[1].Changes) != 1 {
		t.Errorf("segunda versão = %+v", releases[1])
	}
}

func TestParseIgnoraOQueEstaForaDoFormato(t *testing.T) {
	releases := Parse(`# Novidades

- Item solto, antes de qualquer versão.

## versão nova — hoje

- Item de um cabeçalho sem número de versão.

## 1.0.0 — 2026-09-20

- Item bom.
`)

	if len(releases) != 1 {
		t.Fatalf("versões = %d, want 1 (só a 1.0.0): %+v", len(releases), releases)
	}
	if releases[0].Version != "1.0.0" || len(releases[0].Changes) != 1 {
		t.Errorf("versão = %+v", releases[0])
	}

	if vazio := Parse(""); len(vazio) != 0 {
		t.Errorf("arquivo vazio deveria dar lista vazia, veio %+v", vazio)
	}
}

// A tela Sobre mostra as novidades da versão instalada: se o aumento de versão
// esquecer o arquivo, ela fica muda. Este teste é o lembrete.
func TestVersaoAtualEstaNoArquivo(t *testing.T) {
	release := For(version.Version)
	if release == nil {
		t.Fatalf("a versão %s não está no CHANGELOG.md — acrescente as novidades dela", version.Version)
	}
	if len(release.Changes) == 0 {
		t.Errorf("a versão %s está no arquivo, mas sem nenhum item", version.Version)
	}
}

func TestReleasesVemDaMaisNovaParaAMaisAntiga(t *testing.T) {
	releases := Releases()
	if len(releases) < 2 {
		t.Fatalf("esperava várias versões, veio %d", len(releases))
	}
	if releases[len(releases)-1].Version != "1.0.0" {
		t.Errorf("a última deveria ser a 1.0.0, veio %s", releases[len(releases)-1].Version)
	}
}

func TestHandler(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler().Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/changelog", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}

	var body struct {
		Items []Release `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) == 0 || body.Items[0].Version == "" || len(body.Items[0].Changes) == 0 {
		t.Errorf("corpo = %s", rec.Body.String())
	}
}
