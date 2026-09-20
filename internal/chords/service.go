package chords

import (
	"context"

	"agrega-musicas/internal/apperr"
)

const searchLimit = 50

type Service struct {
	repo *Repository
	meta Meta
}

// NewService monta a meta (tônicas e sufixos, na ordem do chords-db) a partir
// do seed embutido.
func NewService(repo *Repository) (*Service, error) {
	data, err := LoadSeed()
	if err != nil {
		return nil, err
	}
	meta := Meta{Roots: make([]string, 0, len(data.Keys)), Suffixes: make([]SuffixMeta, 0, len(data.Suffixes))}
	for _, root := range data.Keys {
		meta.Roots = append(meta.Roots, SharpRoot(root))
	}
	for _, s := range data.Suffixes {
		suffix := SharpSuffix(s)
		meta.Suffixes = append(meta.Suffixes, SuffixMeta{Suffix: suffix, Label: SuffixLabel(suffix)})
	}
	return &Service{repo: repo, meta: meta}, nil
}

func (s *Service) Meta() Meta { return s.meta }

// Get devolve o acorde com os shapes, ou nil se não existir.
func (s *Service) Get(ctx context.Context, root, suffix string) (*Chord, error) {
	return s.repo.GetByRootSuffix(ctx, root, suffix)
}

func (s *Service) ByID(ctx context.Context, id int64) (*Chord, error) {
	c, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if c == nil {
		return nil, apperr.NotFound("Acorde não encontrado")
	}
	return c, nil
}

// Search busca pelo nome, com equivalência enarmônica ("Db7" acha "C#7").
func (s *Service) Search(ctx context.Context, q string) ([]Chord, error) {
	prefix := ParseQuery(q)
	if prefix == "" {
		return []Chord{}, nil
	}
	return s.repo.Search(ctx, prefix, searchLimit)
}
