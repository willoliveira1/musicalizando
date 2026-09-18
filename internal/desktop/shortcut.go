package desktop

import (
	"encoding/json"
	"sync"
	"time"
)

// fullscreenGrace é quanto tempo depois de sair da tela cheia um Esc ainda
// conta como "da tela cheia". O aviso do atalho nativo passa por uma goroutine
// e pela fila da janela, que nessa hora está se redimensionando; ele pode
// chegar à tela depois de a tela cheia já ter acabado.
const fullscreenGrace = 1500 * time.Millisecond

// FullscreenTracker guarda se a janela está em tela cheia (vídeo de um site
// embutido) ou saiu dela há pouco. É alimentado pelos eventos de tela cheia
// da janela e consultado quando um atalho nativo dispara.
type FullscreenTracker struct {
	mu         sync.Mutex
	fullscreen bool
	exitedAt   time.Time
	now        func() time.Time
}

func NewFullscreenTracker() *FullscreenTracker {
	return &FullscreenTracker{now: time.Now}
}

func (t *FullscreenTracker) Enter() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.fullscreen = true
}

func (t *FullscreenTracker) Exit() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.fullscreen = false
	t.exitedAt = t.now()
}

// Recent diz se a janela está em tela cheia ou saiu dela há menos de fullscreenGrace.
func (t *FullscreenTracker) Recent() bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.fullscreen || (!t.exitedAt.IsZero() && t.now().Sub(t.exitedAt) < fullscreenGrace)
}

// ShortcutJS monta o JavaScript que avisa a tela de um atalho nativo, com o
// evento app-shortcut (detail: {key, windowFullscreen}).
func ShortcutJS(key string, windowFullscreen bool) string {
	detail, _ := json.Marshal(struct {
		Key              string `json:"key"`
		WindowFullscreen bool   `json:"windowFullscreen"`
	}{key, windowFullscreen})
	return "window.dispatchEvent(new CustomEvent('app-shortcut', {detail: " + string(detail) + "}))"
}
