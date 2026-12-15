package appdir

import (
	"os"
	"path/filepath"
	"strconv"
)

// RemoteDebugPort devolve a porta de depuração do WebView2 pedida em
// MUSICALIZANDO_REMOTE_DEBUG_PORT (usada só pela validação automática no app real,
// que controla a janela com o Playwright). Sem a variável, ou com valor
// inválido, devolve ok=false e o app abre normalmente.
func RemoteDebugPort() (port int, ok bool) {
	port, err := strconv.Atoi(os.Getenv("MUSICALIZANDO_REMOTE_DEBUG_PORT"))
	if err != nil || port < 1024 || port > 65535 {
		return 0, false
	}
	return port, true
}

// WebviewDir devolve a pasta do perfil do WebView2 dentro de dataDir, para a
// validação automática não usar os cookies e logins do app de verdade.
func WebviewDir(dataDir string) string {
	return filepath.Join(dataDir, "webview")
}
