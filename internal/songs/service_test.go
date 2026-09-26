package songs

import (
	"context"
	"errors"
	"strings"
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

// --- Estilo musical e ordenação (Etapa 16) ---

func criar(t *testing.T, svc *Service, title, artist, status, genre string) Song {
	t.Helper()
	song, err := svc.Create(context.Background(), Input{
		Title: title, Artist: artist, Status: status, Genre: genre,
		Links: []LinkInput{{URL: "https://www.cifraclub.com.br/" + title}},
	})
	if err != nil {
		t.Fatalf("Create %s: %v", title, err)
	}
	return song
}

func titulos(songs []Song) []string {
	out := make([]string, len(songs))
	for i, s := range songs {
		out[i] = s.Title
	}
	return out
}

func TestGenreNoCadastro(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	// Espaços em volta são recortados; sem estilo continua vazio.
	song := criar(t, svc, "Wonderwall", "Oasis", StatusLearning, "  Rock  ")
	if song.Genre != "Rock" {
		t.Errorf("genre = %q, want Rock", song.Genre)
	}
	if sem := criar(t, svc, "Creep", "Radiohead", StatusLearning, ""); sem.Genre != "" {
		t.Errorf("sem estilo virou %q", sem.Genre)
	}

	// O mesmo estilo escrito diferente reaproveita a grafia já cadastrada.
	outra := criar(t, svc, "Live Forever", "Oasis", StatusLearning, "rock")
	if outra.Genre != "Rock" {
		t.Errorf("grafia = %q, want Rock (a que já existia)", outra.Genre)
	}
	// Inclusive sem acento: "sertanejo" e "Sertanejo" são o mesmo estilo.
	criar(t, svc, "Evidências", "Chitãozinho", StatusLearning, "Sertanejo")
	seAcento := criar(t, svc, "Fio de Cabelo", "Chitãozinho", StatusLearning, "sertanejo")
	if seAcento.Genre != "Sertanejo" {
		t.Errorf("grafia = %q, want Sertanejo", seAcento.Genre)
	}

	genres, err := svc.Genres(ctx)
	if err != nil {
		t.Fatalf("Genres: %v", err)
	}
	if len(genres) != 2 || genres[0] != "Rock" || genres[1] != "Sertanejo" {
		t.Errorf("genres = %v, want [Rock Sertanejo]", genres)
	}

	// Tamanho máximo.
	_, err = svc.Create(ctx, Input{
		Title: "X", Artist: "Y", Genre: strings.Repeat("a", maxGenreLen+1),
		Links: []LinkInput{{URL: "https://example.com"}},
	})
	wantFieldError(t, err, "genre")
}

func TestUpdateGenre(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	song := criar(t, svc, "Wonderwall", "Oasis", StatusLearning, "Rock")
	trocada, err := svc.UpdateGenre(ctx, song.ID, GenreInput{Genre: "Britpop"})
	if err != nil {
		t.Fatalf("UpdateGenre: %v", err)
	}
	if trocada.Genre != "Britpop" {
		t.Errorf("genre = %q", trocada.Genre)
	}
	// O resto da música fica intacto.
	if trocada.Title != song.Title || trocada.Artist != song.Artist || trocada.Status != song.Status || len(trocada.Links) != 1 {
		t.Errorf("a troca de estilo mexeu no resto: %+v", trocada)
	}

	// Limpar o estilo.
	limpa, err := svc.UpdateGenre(ctx, song.ID, GenreInput{Genre: ""})
	if err != nil || limpa.Genre != "" {
		t.Errorf("limpar: genre = %q, err = %v", limpa.Genre, err)
	}

	if _, err := svc.UpdateGenre(ctx, 9999, GenreInput{Genre: "Rock"}); err == nil {
		t.Error("id inexistente devia dar erro")
	} else {
		wantAppErrKind(t, err, apperr.KindNotFound)
	}

	_, err = svc.UpdateGenre(ctx, song.ID, GenreInput{Genre: strings.Repeat("a", maxGenreLen+1)})
	wantFieldError(t, err, "genre")
}

func TestOrdenacaoPorCadaColuna(t *testing.T) {
	svc := newTestService(t)
	ctx := context.Background()

	criar(t, svc, "Creep", "Radiohead", StatusLearned, "Rock")
	criar(t, svc, "Bolero", "Zeca", StatusNone, "")
	criar(t, svc, "Asa Branca", "Luiz Gonzaga", StatusWantToLearn, "Baião")
	criar(t, svc, "Dança", "Ana", StatusLearning, "pop")

	casos := []struct {
		sort, dir string
		want      []string
	}{
		{"title", "asc", []string{"Asa Branca", "Bolero", "Creep", "Dança"}},
		{"title", "desc", []string{"Dança", "Creep", "Bolero", "Asa Branca"}},
		{"artist", "asc", []string{"Dança", "Asa Branca", "Creep", "Bolero"}},
		{"artist", "desc", []string{"Bolero", "Creep", "Asa Branca", "Dança"}},
		// Status na ordem do aprendizado, não alfabética.
		{"status", "asc", []string{"Bolero", "Asa Branca", "Dança", "Creep"}},
		{"status", "desc", []string{"Creep", "Dança", "Asa Branca", "Bolero"}},
		// Sem estilo fica no fim nos dois sentidos.
		{"genre", "asc", []string{"Asa Branca", "Dança", "Creep", "Bolero"}},
		{"genre", "desc", []string{"Creep", "Dança", "Asa Branca", "Bolero"}},
		// Parâmetro desconhecido cai no padrão (artista, crescente).
		{"bogus", "bogus", []string{"Dança", "Asa Branca", "Creep", "Bolero"}},
		{"", "", []string{"Dança", "Asa Branca", "Creep", "Bolero"}},
	}
	for _, c := range casos {
		songs, err := svc.List(ctx, Filter{Sort: c.sort, Dir: c.dir})
		if err != nil {
			t.Fatalf("List %s %s: %v", c.sort, c.dir, err)
		}
		got := titulos(songs)
		if len(got) != len(c.want) {
			t.Fatalf("sort=%s dir=%s: %v", c.sort, c.dir, got)
		}
		for i := range got {
			if got[i] != c.want[i] {
				t.Errorf("sort=%s dir=%s: ordem = %v, want %v", c.sort, c.dir, got, c.want)
				break
			}
		}
	}
}
