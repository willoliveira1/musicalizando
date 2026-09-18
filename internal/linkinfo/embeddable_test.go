package linkinfo

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCheckEmbeddableHeaders(t *testing.T) {
	tests := []struct {
		name       string
		headers    map[string][]string
		embeddable bool
		reason     string
	}{
		{"sem cabeçalhos", nil, true, ""},
		{"X-Frame-Options DENY", map[string][]string{"X-Frame-Options": {"DENY"}}, false, "x-frame-options"},
		{"X-Frame-Options sameorigin minúsculo", map[string][]string{"X-Frame-Options": {"sameorigin"}}, false, "x-frame-options"},
		{"frame-ancestors 'self'", map[string][]string{"Content-Security-Policy": {"default-src 'self'; frame-ancestors 'self' www.911tabs.com"}}, false, "frame-ancestors"},
		{"frame-ancestors 'none'", map[string][]string{"Content-Security-Policy": {"frame-ancestors 'none'"}}, false, "frame-ancestors"},
		{"frame-ancestors *", map[string][]string{"Content-Security-Policy": {"frame-ancestors *"}}, true, ""},
		{"frame-ancestors com a origem do app", map[string][]string{"Content-Security-Policy": {"frame-ancestors 'self' http://wails.localhost"}}, true, ""},
		{"CSP sem frame-ancestors + X-Frame-Options DENY", map[string][]string{
			"Content-Security-Policy": {"script-src 'self'"},
			"X-Frame-Options":         {"DENY"},
		}, false, "x-frame-options"},
		{"frame-ancestors * vence X-Frame-Options DENY", map[string][]string{
			"Content-Security-Policy": {"frame-ancestors *"},
			"X-Frame-Options":         {"DENY"},
		}, true, ""},
		{"Report-Only não bloqueia", map[string][]string{"Content-Security-Policy-Report-Only": {"frame-ancestors 'none'"}}, true, ""},
		{"duas políticas, uma bloqueia", map[string][]string{"Content-Security-Policy": {"frame-ancestors *", "frame-ancestors 'self'"}}, false, "frame-ancestors"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				for k, vs := range tt.headers {
					for _, v := range vs {
						w.Header().Add(k, v)
					}
				}
				w.WriteHeader(http.StatusOK)
			}))
			defer server.Close()

			svc := &Service{client: server.Client()}
			got, err := svc.CheckEmbeddable(context.Background(), server.URL+"/pagina")
			if err != nil {
				t.Fatalf("CheckEmbeddable: %v", err)
			}
			want := Embeddable{Embeddable: tt.embeddable, Checked: true, Reason: tt.reason}
			if got != want {
				t.Fatalf("got %+v, want %+v", got, want)
			}
		})
	}
}

func TestCheckEmbeddableFollowsRedirect(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("/inicio", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/destino", http.StatusFound)
	})
	mux.HandleFunc("/destino", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Frame-Options", "DENY")
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	svc := &Service{client: server.Client()}
	got, err := svc.CheckEmbeddable(context.Background(), server.URL+"/inicio")
	if err != nil {
		t.Fatalf("CheckEmbeddable: %v", err)
	}
	if got.Embeddable || got.Reason != "x-frame-options" {
		t.Fatalf("got %+v, want bloqueado pelo destino do redirecionamento", got)
	}
}

func TestCheckEmbeddableErrorStatusStillUsesHeaders(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
	}))
	defer server.Close()

	svc := &Service{client: server.Client()}
	got, _ := svc.CheckEmbeddable(context.Background(), server.URL)
	if got != (Embeddable{Embeddable: true, Checked: true}) {
		t.Fatalf("got %+v", got)
	}
}

func TestCheckEmbeddableTimeoutIsUnchecked(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(200 * time.Millisecond)
	}))
	defer server.Close()

	svc := &Service{client: &http.Client{Timeout: 20 * time.Millisecond}}
	got, err := svc.CheckEmbeddable(context.Background(), server.URL)
	if err != nil {
		t.Fatalf("CheckEmbeddable: %v", err)
	}
	if got != (Embeddable{Embeddable: true, Checked: false}) {
		t.Fatalf("got %+v, want embutível sem conferência", got)
	}
}

func TestEmbeddableHandlerRejectsBadURL(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(NewService()).Register(mux)

	for _, path := range []string{"/api/link-info/embeddable", "/api/link-info/embeddable?url=ftp://x", "/api/link-info/embeddable?url=javascript:alert(1)"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400", path, rec.Code)
		}
	}
}
