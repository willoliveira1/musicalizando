package update

import (
	"os"
	"strconv"
	"time"
)

// WaitFlag é como o app que reinicia diz ao novo qual processo esperar
// fechar: `musicalizando.exe --esperar-processo <pid>`. O WebView2 não cria a
// janela enquanto o processo antigo ainda segura a pasta de perfil dele
// (erro 8007139f), e o banco e a restauração de backup também querem o antigo
// fora do caminho.
const WaitFlag = "--esperar-processo"

// WaitArgs são os argumentos do processo novo.
func WaitArgs(pid int) []string {
	return []string{WaitFlag, strconv.Itoa(pid)}
}

// ParseWait lê o pid de WaitArgs; ok=false se os argumentos são outros.
func ParseWait(args []string) (pid int, ok bool) {
	if len(args) != 2 || args[0] != WaitFlag {
		return 0, false
	}
	pid, err := strconv.Atoi(args[1])
	if err != nil || pid <= 0 {
		return 0, false
	}
	return pid, true
}

// WaitForExit espera o processo pid terminar, até timeout. true se ele já
// não existe (ou terminou a tempo).
func WaitForExit(pid int, timeout time.Duration) bool {
	p, err := os.FindProcess(pid)
	if err != nil {
		return true // no Windows, FindProcess falha quando o processo não existe
	}
	done := make(chan struct{})
	go func() {
		_, _ = p.Wait()
		close(done)
	}()
	select {
	case <-done:
		return true
	case <-time.After(timeout):
		_ = p.Release()
		return false
	}
}
