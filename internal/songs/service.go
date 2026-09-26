// Package songs implementa o repertório de músicas: cadastro, listagem,
// busca e links.
package songs

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"unicode/utf8"

	"agrega-musicas/internal/apperr"
	"agrega-musicas/internal/linkinfo"
	"agrega-musicas/internal/textnorm"
)

// Limites de cada campo.
const (
	maxTitleLen  = 200
	maxArtistLen = 200
	maxNotesLen  = 5000
	maxGenreLen  = 40 // em caracteres, não em bytes
	maxLinks     = 5
)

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
	genre, erro := parseGenre(raw)
	if erro != "" {
		return "", apperr.Validation(map[string]string{"genre": erro})
	}
	if genre == "" {
		return "", nil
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
	row, links, err := parseInput(in)
	if err != nil {
		return fields{}, nil, err
	}
	// O estilo precisa do banco: um estilo equivalente já cadastrado manda na
	// grafia ("rock" vira o "Rock" que já existe).
	if row.Genre, err = s.normalizeGenre(ctx, row.Genre); err != nil {
		return fields{}, nil, err
	}
	return row, links, nil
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
	return slices.Contains(StatusOrder, status)
}

// --- Regras de cada campo ---
//
// Cada uma devolve o valor já pronto e, quando há problema, a mensagem do
// campo. parseInput junta tudo num erro só, para a tela receber os problemas
// de uma vez (422 com todos os campos).

func parseTitle(raw string) (string, string) {
	title := strings.TrimSpace(raw)
	switch {
	case title == "":
		return "", "Obrigatório"
	case len(title) > maxTitleLen:
		return "", fmt.Sprintf("Máximo de %d caracteres", maxTitleLen)
	}
	return title, ""
}

func parseArtist(raw string) (string, string) {
	artist := strings.TrimSpace(raw)
	switch {
	case artist == "":
		return "", "Obrigatório"
	case len(artist) > maxArtistLen:
		return "", fmt.Sprintf("Máximo de %d caracteres", maxArtistLen)
	}
	return artist, ""
}

// Sem status escolhido, a música nasce como "aprendendo" (é o caso comum:
// cadastrar uma música que se está começando a tocar).
func parseStatus(raw string) (string, string) {
	status := strings.TrimSpace(raw)
	if status == "" {
		return StatusLearning, ""
	}
	if !validStatus(status) {
		return "", "Status inválido"
	}
	return status, ""
}

func parseNotes(raw string) (string, string) {
	if len(raw) > maxNotesLen {
		return "", fmt.Sprintf("Máximo de %d caracteres", maxNotesLen)
	}
	return raw, ""
}

// parseGenre é só a parte que não depende do banco; reaproveitar a grafia de
// um estilo já cadastrado fica em normalizeGenre.
func parseGenre(raw string) (string, string) {
	genre := strings.TrimSpace(raw)
	if utf8.RuneCountInString(genre) > maxGenreLen {
		return "", fmt.Sprintf("Máximo de %d caracteres", maxGenreLen)
	}
	return genre, ""
}

// Todo link vira src de iframe ou vai para a janela colada: só http/https com
// host passam.
func parseLink(raw string) (linkRow, string) {
	rawURL := strings.TrimSpace(raw)
	parsed, err := url.Parse(rawURL)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return linkRow{}, "URL inválida"
	}
	return linkRow{URL: rawURL, Provider: linkinfo.DetectProvider(rawURL)}, ""
}

// parseInput monta a linha pronta para gravar. Antes da Etapa 18 isto era uma
// função só, devolvendo seis valores posicionais e com as regras de todos os
// campos misturadas.
func parseInput(in Input) (fields, []linkRow, error) {
	problemas := map[string]string{}
	anota := func(campo, erro string) {
		if erro != "" {
			problemas[campo] = erro
		}
	}

	title, erro := parseTitle(in.Title)
	anota("title", erro)
	artist, erro := parseArtist(in.Artist)
	anota("artist", erro)
	status, erro := parseStatus(in.Status)
	anota("status", erro)
	genre, erro := parseGenre(in.Genre)
	anota("genre", erro)
	notes, erro := parseNotes(in.Notes)
	anota("notes", erro)

	if len(in.Links) == 0 || len(in.Links) > maxLinks {
		problemas["links"] = fmt.Sprintf("Informe de 1 a %d links", maxLinks)
	}
	links := make([]linkRow, 0, len(in.Links))
	for i, l := range in.Links {
		link, erro := parseLink(l.URL)
		if erro != "" {
			anota(fmt.Sprintf("links.%d.url", i), erro)
			continue
		}
		links = append(links, link)
	}

	if len(problemas) > 0 {
		return fields{}, nil, apperr.Validation(problemas)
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
