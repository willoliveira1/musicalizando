package update

import "testing"

func TestParseVersion(t *testing.T) {
	cases := map[string]Version{
		"1.15.0":   {1, 15, 0},
		"v1.15.0":  {1, 15, 0},
		" v2.0.10": {2, 0, 10},
		"0.0.0":    {0, 0, 0},
	}
	for in, want := range cases {
		got, err := ParseVersion(in)
		if err != nil || got != want {
			t.Errorf("ParseVersion(%q) = %v, %v; want %v", in, got, err, want)
		}
	}

	for _, in := range []string{"", "1.15", "1.15.0.1", "1.15.0-beta", "v1.x.0", "1.-1.0", "1.01.0", "vv1.0.0"} {
		if _, err := ParseVersion(in); err == nil {
			t.Errorf("ParseVersion(%q) aceitou; devia recusar", in)
		}
	}
}

func TestVersionNewer(t *testing.T) {
	v := func(s string) Version {
		t.Helper()
		got, err := ParseVersion(s)
		if err != nil {
			t.Fatal(err)
		}
		return got
	}

	cases := []struct {
		a, b string
		want bool
	}{
		{"1.15.0", "1.14.0", true},
		{"1.14.0", "1.15.0", false},
		{"1.14.0", "1.14.0", false},
		{"2.0.0", "1.99.99", true},
		{"1.14.1", "1.14.0", true},
		{"1.10.0", "1.9.0", true}, // número, não texto
	}
	for _, c := range cases {
		if got := v(c.a).Newer(v(c.b)); got != c.want {
			t.Errorf("%s.Newer(%s) = %v; want %v", c.a, c.b, got, c.want)
		}
	}
	if s := v("v1.2.3").String(); s != "1.2.3" {
		t.Errorf("String = %q", s)
	}
}
