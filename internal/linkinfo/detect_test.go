package linkinfo

import "testing"

func TestDetectProvider(t *testing.T) {
	cases := []struct {
		url  string
		want string
	}{
		{"https://www.cifraclub.com.br/oasis/wonderwall/", "cifraclub"},
		{"https://cifraclub.com.br/oasis/wonderwall/", "cifraclub"},
		{"https://m.cifraclub.com.br/oasis/wonderwall/", "cifraclub"},
		{"https://www.songsterr.com/a/wsa/oasis-wonderwall-tab-s2", "songsterr"},
		{"https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144", "ultimateguitar"},
		{"https://www.youtube.com/watch?v=6hzrDeceEKc", "youtube"},
		{"https://youtu.be/6hzrDeceEKc", "youtube"},
		{"https://m.youtube.com/watch?v=6hzrDeceEKc", "youtube"},
		{"https://example.com/foo", "other"},
		{"not a url", "other"},
	}

	for _, c := range cases {
		if got := DetectProvider(c.url); got != c.want {
			t.Errorf("DetectProvider(%q) = %q, want %q", c.url, got, c.want)
		}
	}
}
