// Package songs implementa o repertório de músicas: cadastro, listagem,
// busca e links.
package songs

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"unicode/utf8"

	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/linkinfo"
	"agrega-musicas/internal/textnorm"
)

// maxGenreLen é o tamanho máximo do estilo musical, em caracteres.
const maxGenreLen = 40

type Service struct{ repo *Repository }

func NewService(repo *Repository) *Service { return &Service{repo: repo} }

func (s *Service) List(ctx context.Context, f Filter) ([]Song, error) {
	if f.Status != "" && !validStatus(f.Status) {
		return nil, apperr.BadRequest("status inválido")
	}
	f.Q = textnorm.Normalize(f.Q)
	return s.repo.List(ctx, f)
}

// Genres lista os estilos já usados, para sugerir na edição e no menu da lista.
func (s *Service) Genres(ctx context.Context) ([]string, error) {
	return s.repo.Genres(ctx)
}

// UpdateGenre troca só o estilo, sem mexer no resto da música.
func (s *Service) UpdateGenre(ctx context.Context, id int64, in GenreInput) (Song, error) {
	genre, err := s.normalizeGenre(ctx, in.Genre)
	if err != nil {
		return Song{}, err
	}
	if err := s.repo.UpdateGenre(ctx, id, genre); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Song{}, apperr.NotFound("Música não encontrada")
		}
		return Song{}, err
	}
	return s.Get(ctx, id)
}

// normalizeGenre recorta espaços, confere o tamanho e reaproveita a grafia de
// um estilo equivalente que já exista ("rock" vira o "Rock" já cadastrado),
// para o mesmo estilo não virar dois na lista.
func (s *Service) normalizeGenre(ctx context.Context, raw string) (string, error) {
	genre := strings.TrimSpace(raw)
	if genre == "" {
		return "", nil
	}
	if utf8.RuneCountInString(genre) > maxGenreLen {
		return "", apperr.Validation(map[string]string{"genre": fmt.Sprintf("Máximo de %d caracteres", maxGenreLen)})
	}

	existing, err := s.repo.Genres(ctx)
	if err != nil {
		return "", err
	}
	wanted := textnorm.Normalize(genre)
	for _, e := range existing {
		if textnorm.Normalize(e) == wanted {
			return e, nil
		}
	}
	return genre, nil
}

func (s *Service) Get(ctx context.Context, id int64) (Song, error) {
	song, err := s.repo.Get(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return Song{}, apperr.NotFound("Música não encontrada")
	}
	if err != nil {
		return Song{}, err
	}
	return song, nil
}

func (s *Service) Create(ctx context.Context, in Input) (Song, error) {
	row, links, err := s.prepare(ctx, in)
	if err != nil {
		return Song{}, err
	}

	id, err := s.repo.Create(ctx, row, links)
	if err != nil {
		return Song{}, err
	}
	return s.Get(ctx, id)
}

// prepare valida a entrada e monta a linha pronta para gravar.
func (s *Service) prepare(ctx context.Context, in Input) (fields, []linkRow, error) {
	title, artist, status, notes, links, err := validate(in)
	if err != nil {
		return fields{}, nil, err
	}
	genre, err := s.normalizeGenre(ctx, in.Genre)
	if err != nil {
		return fields{}, nil, err
	}
	return fields{
		Title:      title,
		Artist:     artist,
		Status:     status,
		Genre:      genre,
		Notes:      notes,
		SearchText: textnorm.Normalize(title + " " + artist),
	}, links, nil
}

// UpdateStatus troca só o status, sem mexer no resto da música.
func (s *Service) UpdateStatus(ctx context.Context, id int64, in StatusInput) (Song, error) {
	if !validStatus(in.Status) {
		return Song{}, apperr.Validation(map[string]string{"status": "Status inválido"})
	}
	if err := s.repo.UpdateStatus(ctx, id, in.Status); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Song{}, apperr.NotFound("Música não encontrada")
		}
		return Song{}, err
	}
	return s.Get(ctx, id)
}

func (s *Service) Update(ctx context.Context, id int64, in Input) (Song, error) {
	row, links, err := s.prepare(ctx, in)
	if err != nil {
		return Song{}, err
	}

	if err := s.repo.Update(ctx, id, row, links); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Song{}, apperr.NotFound("Música não encontrada")
		}
		return Song{}, err
	}
	return s.Get(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id int64) error {
	if err := s.repo.Delete(ctx, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return apperr.NotFound("Música não encontrada")
		}
		return err
	}
	return nil
}

func validStatus(status string) bool {
	switch status {
	case StatusNone, StatusWantToLearn, StatusLearning, StatusLearned:
		return true
	}
	return false
}

func validate(in Input) (title, artist, status, notes string, links []linkRow, err error) {
	fields := map[string]string{}

	title = strings.TrimSpace(in.Title)
	if title == "" {
		fields["title"] = "Obrigatório"
	} else if len(title) > 200 {
		fields["title"] = "Máximo de 200 caracteres"
	}

	artist = strings.TrimSpace(in.Artist)
	if artist == "" {
		fields["artist"] = "Obrigatório"
	} else if len(artist) > 200 {
		fields["artist"] = "Máximo de 200 caracteres"
	}

	status = strings.TrimSpace(in.Status)
	if status == "" {
		status = StatusLearning
	} else if !validStatus(status) {
		fields["status"] = "Status inválido"
	}

	notes = in.Notes
	if len(notes) > 5000 {
		fields["notes"] = "Máximo de 5000 caracteres"
	}

	if len(in.Links) == 0 || len(in.Links) > 5 {
		fields["links"] = "Informe de 1 a 5 links"
	}

	links = make([]linkRow, 0, len(in.Links))
	for i, l := range in.Links {
		rawURL := strings.TrimSpace(l.URL)
		parsed, parseErr := url.Parse(rawURL)
		if parseErr != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			fields[fmt.Sprintf("links.%d.url", i)] = "URL inválida"
			continue
		}
		links = append(links, linkRow{URL: rawURL, Provider: linkinfo.DetectProvider(rawURL)})
	}

	if len(fields) > 0 {
		err = apperr.Validation(fields)
		return
	}
	return title, artist, status, notes, links, nil
}
