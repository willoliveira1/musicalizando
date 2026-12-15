package appdir

import (
	"path/filepath"
	"testing"
)

func TestRemoteDebugPort(t *testing.T) {
	cases := []struct {
		value  string
		port   int
		wantOK bool
	}{
		{"", 0, false},
		{"abc", 0, false},
		{"80", 0, false},
		{"70000", 0, false},
		{"9333", 9333, true},
	}
	for _, c := range cases {
		t.Setenv("MUSICALIZANDO_REMOTE_DEBUG_PORT", c.value)
		port, ok := RemoteDebugPort()
		if port != c.port || ok != c.wantOK {
			t.Errorf("valor %q: got (%d, %v), want (%d, %v)", c.value, port, ok, c.port, c.wantOK)
		}
	}
}

func TestWebviewDir(t *testing.T) {
	if got, want := WebviewDir(`C:\dados`), filepath.Join(`C:\dados`, "webview"); got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}
