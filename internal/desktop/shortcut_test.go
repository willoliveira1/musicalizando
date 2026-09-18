package desktop

import (
	"testing"
	"time"
)

func TestFullscreenTracker(t *testing.T) {
	now := time.Date(2026, 9, 17, 12, 0, 0, 0, time.UTC)
	tr := NewFullscreenTracker()
	tr.now = func() time.Time { return now }

	if tr.Recent() {
		t.Fatal("sem nunca entrar em tela cheia, Recent deveria ser false")
	}

	tr.Enter()
	if !tr.Recent() {
		t.Fatal("em tela cheia, Recent deveria ser true")
	}

	tr.Exit()
	now = now.Add(fullscreenGrace - time.Millisecond)
	if !tr.Recent() {
		t.Fatal("logo depois de sair, Recent deveria ser true")
	}

	now = now.Add(2 * time.Millisecond)
	if tr.Recent() {
		t.Fatal("passado o prazo, Recent deveria ser false")
	}
}

func TestShortcutJS(t *testing.T) {
	got := ShortcutJS("escape", true)
	want := `window.dispatchEvent(new CustomEvent('app-shortcut', {detail: {"key":"escape","windowFullscreen":true}}))`
	if got != want {
		t.Errorf("got %s\nwant %s", got, want)
	}
}
