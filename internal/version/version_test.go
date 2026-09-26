package version

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A versão mora em três lugares que precisam andar juntos: esta constante (o
// que a tela e o GET /api/health mostram), o config.yml (de onde o Wails gera
// os assets) e o info.json (as propriedades do .exe no Windows). Este teste
// existe porque esquecer um deles não quebra nada na hora — só aparece muito
// depois, com o app se dizendo de uma versão que não é a dele.
func TestVersaoIgualNosTresLugares(t *testing.T) {
	raiz := filepath.Join("..", "..")

	for _, arquivo := range []string{
		filepath.Join(raiz, "build", "config.yml"),
		filepath.Join(raiz, "build", "windows", "info.json"),
	} {
		conteudo, err := os.ReadFile(arquivo)
		if err != nil {
			t.Fatalf("lendo %s: %v", arquivo, err)
		}
		if !strings.Contains(string(conteudo), `"`+Version+`"`) {
			t.Errorf("%s não menciona a versão %q — atualize os três lugares juntos", filepath.Base(arquivo), Version)
		}
	}
}

func TestVersaoTemTresNumeros(t *testing.T) {
	partes := strings.Split(Version, ".")
	if len(partes) != 3 {
		t.Fatalf("Version = %q, esperado maior.menor.correção", Version)
	}
	for _, parte := range partes {
		if parte == "" || strings.ContainsAny(parte, "abcdefghijklmnopqrstuvwxyz") {
			t.Errorf("Version = %q: %q não é um número", Version, parte)
		}
	}
}
