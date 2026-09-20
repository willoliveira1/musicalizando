package chords

import "testing"

func TestDisplayName(t *testing.T) {
	cases := []struct{ root, suffix, want string }{
		{"C", "major", "C"},
		{"C", "minor", "Cm"},
		{"C", "7", "C7"},
		{"C", "m7b5", "Cm7b5"},
		{"C", "/E", "C/E"},
		{"C", "m/B", "Cm/B"},
		{"F#", "maj7", "F#maj7"},
	}
	for _, c := range cases {
		if got := DisplayName(c.root, c.suffix); got != c.want {
			t.Errorf("DisplayName(%q, %q) = %q, want %q", c.root, c.suffix, got, c.want)
		}
	}
}

func TestParseQuery(t *testing.T) {
	cases := []struct{ q, want string }{
		{"db7", "c#7"},
		{"Eb", "d#"},
		{"Ebm7", "d#m7"},
		{"A#m", "a#m"},
		{"Bbm7", "a#m7"},
		{"Ab", "g#"},
		{"C#M7", "c#m7"},
		{"  gb ", "f# "},
		{"cb", "b"},
		{"Fb", "e"},
		{"E#", "f"},
		{"B#7", "c7"},
		{"C/Bb", "c/a#"},
		{"am7", "am7"},
		{"  Xyz ", "xyz"},
		{"", ""},
	}
	for _, c := range cases {
		if got := ParseQuery(c.q); got != c.want {
			t.Errorf("ParseQuery(%q) = %q, want %q", c.q, got, c.want)
		}
	}
}

func TestSharpSpelling(t *testing.T) {
	cases := []struct{ root, suffix, wantRoot, wantSuffix string }{
		{"Eb", "major", "D#", "major"},
		{"Ab", "m7", "G#", "m7"},
		{"Bb", "/Bb", "A#", "/A#"},
		{"C", "m/Bb", "C", "m/A#"},
		{"C", "/D#", "C", "/D#"},
		{"F#", "maj7", "F#", "maj7"},
	}
	for _, c := range cases {
		if got := SharpRoot(c.root); got != c.wantRoot {
			t.Errorf("SharpRoot(%q) = %q, want %q", c.root, got, c.wantRoot)
		}
		if got := SharpSuffix(c.suffix); got != c.wantSuffix {
			t.Errorf("SharpSuffix(%q) = %q, want %q", c.suffix, got, c.wantSuffix)
		}
	}
}
