package songs

import (
	"context"
	"errors"
	"testing"

	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/db"
)

func newTestService(t *testing.T) *Service {
	t.Helper()
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	return NewService(NewRepository(sqlDB))
}

func wantAppErrKind(t *testing.T, err error, kind apperr.Kind) {
	t.Helper()
	var appErr *apperr.Error
	if !errors.As(err, &appErr) {
		t.Fatalf("err = %v, want *apperr.Error", err)
	}
	if appErr.Kind != kind {
		t.Fatalf("kind = %q, want %q", appErr.Kind, kind)
	}
}

func wantFieldError(t *testing.T, err error, field string) {
	t.Helper()
	var appErr *apperr.Error
	if !errors.As(err, &appErr) {
		t.Fatalf("err = %v, want *apperr.Error", err)
	}
	if appErr.Kind != apperr.KindValidation {
		t.Fatalf("kind = %q, want validation", appErr.Kind)
	}
	if _, ok := appErr.Fields[field]; !ok {
		t.Fatalf("fields = %v, want key %q", appErr.Fields, field)
	}
}

func TestCreateWithTwoLinks(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	song, err := svc.Create(ctx, Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Links: []LinkInput{
			{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"},
			{URL: "https://www.youtube.com/watch?v=6hzrDeceEKc"},
		},
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if song.Status != StatusLearning {
		t.Fatalf("status = %q, want %q (default)", song.Status, StatusLearning)
	}
	if len(song.Links) != 2 {
		t.Fatalf("links = %d, want 2", len(song.Links))
	}
	if song.Links[0].Provider != "cifraclub" || song.Links[1].Provider != "youtube" {
		t.Fatalf("providers = %q, %q", song.Links[0].Provider, song.Links[1].Provider)
	}
}

func TestUpdateReplacesLinks(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	song, err := svc.Create(ctx, Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Links:  []LinkInput{{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"}},
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	updated, err := svc.Update(ctx, song.ID, Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Links: []LinkInput{
			{URL: "https://www.youtube.com/watch?v=6hzrDeceEKc"},
			{URL: "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144"},
		},
	})
	if err != nil {
		t.Fatalf("Update: %v", err)
	}
	if len(updated.Links) != 2 {
		t.Fatalf("links = %d, want 2", len(updated.Links))
	}
	if updated.Links[0].Provider != "youtube" || updated.Links[1].Provider != "ultimateguitar" {
		t.Fatalf("providers = %q, %q", updated.Links[0].Provider, updated.Links[1].Provider)
	}
}

func TestDeleteCascadesLinks(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	song, err := svc.Create(ctx, Input{
		Title:  "Wonderwall",
		Artist: "Oasis",
		Links:  []LinkInput{{URL: "https://www.cifraclub.com.br/oasis/wonderwall/"}},
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	if err := svc.Delete(ctx, song.ID); err != nil {
		t.Fatalf("Delete: %v", err)
	}

	var count int
	if err := svc.repo.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM song_links WHERE song_id = ?", song.ID).Scan(&count); err != nil {
		t.Fatalf("count links: %v", err)
	}
	if count != 0 {
		t.Fatalf("links restantes = %d, want 0", count)
	}

	_, err = svc.Get(ctx, song.ID)
	wantAppErrKind(t, err, apperr.KindNotFound)
}

func mustCreate(t *testing.T, svc *Service, title, artist, status string) Song {
	t.Helper()
	song, err := svc.Create(context.Background(), Input{
		Title:  title,
		Artist: artist,
		Status: status,
		Links:  []LinkInput{{URL: "https://example.com/" + title}},
	})
	if err != nil {
		t.Fatalf("Create(%q): %v", title, err)
	}
	return song
}

func TestSearchIgnoresAccents(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	mustCreate(t, svc, "Tempo Perdido", "Legião Urbana", StatusLearned)
	mustCreate(t, svc, "Wonderwall", "Oasis", StatusLearning)

	items, err := svc.List(ctx, Filter{Q: "legiao"})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(items) != 1 || items[0].Artist != "Legião Urbana" {
		t.Fatalf("items = %+v, want só Legião Urbana", items)
	}
}

func TestFilterByStatus(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	mustCreate(t, svc, "Tempo Perdido", "Legião Urbana", StatusLearned)
	mustCreate(t, svc, "Wonderwall", "Oasis", StatusLearning)

	items, err := svc.List(ctx, Filter{Status: StatusLearned})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(items) != 1 || items[0].Title != "Tempo Perdido" {
		t.Fatalf("items = %+v, want só Tempo Perdido", items)
	}
}

func TestSortOrders(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	mustCreate(t, svc, "Tempo Perdido", "Legião Urbana", "")
	mustCreate(t, svc, "Anna Júlia", "Los Hermanos", "")
	mustCreate(t, svc, "Wonderwall", "Oasis", "")

	byArtist, err := svc.List(ctx, Filter{Sort: "artist"})
	if err != nil {
		t.Fatalf("List artist: %v", err)
	}
	wantArtistOrder := []string{"Tempo Perdido", "Anna Júlia", "Wonderwall"}
	for i, s := range byArtist {
		if s.Title != wantArtistOrder[i] {
			t.Fatalf("byArtist[%d] = %q, want %q", i, s.Title, wantArtistOrder[i])
		}
	}

	byTitle, err := svc.List(ctx, Filter{Sort: "title"})
	if err != nil {
		t.Fatalf("List title: %v", err)
	}
	wantTitleOrder := []string{"Anna Júlia", "Tempo Perdido", "Wonderwall"}
	for i, s := range byTitle {
		if s.Title != wantTitleOrder[i] {
			t.Fatalf("byTitle[%d] = %q, want %q", i, s.Title, wantTitleOrder[i])
		}
	}
}

func TestValidationErrors(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	_, err := svc.Create(ctx, Input{Artist: "Oasis", Links: []LinkInput{{URL: "https://example.com"}}})
	wantFieldError(t, err, "title")

	_, err = svc.Create(ctx, Input{Title: "Wonderwall", Links: []LinkInput{{URL: "https://example.com"}}})
	wantFieldError(t, err, "artist")

	_, err = svc.Create(ctx, Input{Title: "Wonderwall", Artist: "Oasis", Status: "bogus", Links: []LinkInput{{URL: "https://example.com"}}})
	wantFieldError(t, err, "status")

	_, err = svc.Create(ctx, Input{Title: "Wonderwall", Artist: "Oasis"})
	wantFieldError(t, err, "links")

	_, err = svc.Create(ctx, Input{Title: "Wonderwall", Artist: "Oasis", Links: []LinkInput{{URL: "ftp://x"}}})
	wantFieldError(t, err, "links.0.url")
}

func TestNotFound(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	_, err := svc.Get(ctx, 999)
	wantAppErrKind(t, err, apperr.KindNotFound)

	_, err = svc.Update(ctx, 999, Input{Title: "X", Artist: "Y", Links: []LinkInput{{URL: "https://example.com"}}})
	wantAppErrKind(t, err, apperr.KindNotFound)

	err = svc.Delete(ctx, 999)
	wantAppErrKind(t, err, apperr.KindNotFound)
}
