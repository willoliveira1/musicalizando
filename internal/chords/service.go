package chords

import (
	"context"
	"fmt"
	"slices"

	"agrega-musicas/internal/apperr"
)

const searchLimit = 50

type Service struct {
	repo *Repository
	// Uma meta (tônicas e sufixos) por instrumento: o ukulele tem a lista dele.
	meta map[string]Meta
}

// NewService monta a meta (tônicas e sufixos, na ordem do chords-db) a partir
// do seed embutido.
func NewService(repo *Repository) (*Service, error) {
	metas := map[string]Meta{}
	for _, instrument := range Instruments {
		data, err := LoadSeed(instrument)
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
		metas[instrument] = meta
	}
	return &Service{repo: repo, meta: metas}, nil
}

func (s *Service) Meta(instrument string) Meta { return s.meta[instrument] }

// Get devolve o acorde com os shapes, ou nil se não existir. includeHidden
// traz também as formas escondidas (a tela usa para poder mostrá-las de novo).
func (s *Service) Get(ctx context.Context, instrument, root, suffix string, includeHidden bool) (*Chord, error) {
	return s.repo.GetByRootSuffix(ctx, instrument, root, suffix, includeHidden)
}

func (s *Service) ByID(ctx context.Context, id int64) (*Chord, error) {
	c, err := s.repo.GetByID(ctx, id, true)
	if err != nil {
		return nil, err
	}
	if c == nil {
		return nil, apperr.NotFound("Acorde não encontrado")
	}
	return c, nil
}

// Search busca pelo nome, com equivalência enarmônica ("Db7" acha "C#7").
func (s *Service) Search(ctx context.Context, instrument, q string) ([]Chord, error) {
	prefix := ParseQuery(q)
	if prefix == "" {
		return []Chord{}, nil
	}
	return s.repo.Search(ctx, instrument, prefix, searchLimit)
}

const (
	strings6    = 6
	maxFret     = 24
	maxFinger   = 4
	maxBarres   = 2
	minSounding = 2
)

// validateShape confere só a forma (frets, fingers, barres); root e suffix são
// conferidos à parte, porque a edição não os recebe.
func validateShape(in ShapeInput, fields map[string]string) {
	sounding := 0
	if len(in.Frets) != strings6 {
		fields["frets"] = fmt.Sprintf("Informe %d casas", strings6)
	} else {
		for _, f := range in.Frets {
			if f < -1 || f > maxFret {
				fields["frets"] = fmt.Sprintf("Cada casa vai de -1 (abafada) a %d", maxFret)
				break
			}
			if f >= 0 {
				sounding++
			}
		}
		if _, bad := fields["frets"]; !bad && sounding < minSounding {
			fields["frets"] = fmt.Sprintf("Pelo menos %d cordas precisam soar", minSounding)
		}
	}

	if len(in.Fingers) != strings6 {
		fields["fingers"] = fmt.Sprintf("Informe %d dedos", strings6)
	} else {
		for _, f := range in.Fingers {
			if f < 0 || f > maxFinger {
				fields["fingers"] = fmt.Sprintf("Cada dedo vai de 0 (nenhum) a %d", maxFinger)
				break
			}
		}
	}

	if len(in.Barres) > maxBarres {
		fields["barres"] = fmt.Sprintf("No máximo %d pestanas", maxBarres)
	} else {
		for _, b := range in.Barres {
			if !slices.Contains(in.Frets, b) {
				fields["barres"] = "A pestana precisa estar numa casa usada pelo shape"
				break
			}
		}
	}
}

func (s *Service) validateChordName(in ShapeInput, fields map[string]string) {
	meta := s.meta[in.Instrument]
	if !slices.Contains(meta.Roots, in.Root) {
		fields["root"] = "Tônica desconhecida"
	}
	if !slices.ContainsFunc(meta.Suffixes, func(m SuffixMeta) bool { return m.Suffix == in.Suffix }) {
		fields["suffix"] = "Tipo de acorde desconhecido"
	}
}

// CreateShape grava um shape próprio e devolve o acorde inteiro.
func (s *Service) CreateShape(ctx context.Context, in ShapeInput) (*Chord, error) {
	if in.Instrument == "" {
		in.Instrument = InstrumentGuitar
	}
	if !ValidInstrument(in.Instrument) {
		return nil, apperr.Validation(map[string]string{"instrument": "Use guitar ou ukulele"})
	}
	fields := map[string]string{}
	s.validateChordName(in, fields)
	validateShape(in, fields)
	if len(fields) > 0 {
		return nil, apperr.Validation(fields)
	}

	chordID, err := s.repo.CreateShape(ctx, in.Instrument, in.Root, in.Suffix, in.Frets, in.Fingers, in.Barres)
	if err != nil {
		return nil, err
	}
	return s.ByID(ctx, chordID)
}

// UpdateShape aceita qualquer forma: editar uma do dicionário a torna sua
// (dá para voltar ao original pelo acorde).
func (s *Service) UpdateShape(ctx context.Context, id int64, in ShapeInput) (*Chord, error) {
	row, err := s.existingShape(ctx, id)
	if err != nil {
		return nil, err
	}
	fields := map[string]string{}
	validateShape(in, fields)
	if len(fields) > 0 {
		return nil, apperr.Validation(fields)
	}
	if err := s.repo.UpdateShape(ctx, id, in.Frets, in.Fingers, in.Barres); err != nil {
		return nil, err
	}
	return s.ByID(ctx, row.ChordID)
}

func (s *Service) DeleteShape(ctx context.Context, id int64) error {
	if _, err := s.customShape(ctx, id); err != nil {
		return err
	}
	return s.repo.DeleteShape(ctx, id)
}

// SetFavorite vale para qualquer shape, inclusive os do chords-db.
func (s *Service) SetFavorite(ctx context.Context, id int64, favorite bool) (*Shape, error) {
	row, err := s.repo.ShapeByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if row == nil {
		return nil, apperr.NotFound("Shape não encontrado")
	}
	if err := s.repo.SetFavorite(ctx, id, favorite); err != nil {
		return nil, err
	}
	chord, err := s.ByID(ctx, row.ChordID)
	if err != nil {
		return nil, err
	}
	for _, shape := range chord.Shapes {
		if shape.ID == id {
			return &shape, nil
		}
	}
	return nil, apperr.NotFound("Shape não encontrado")
}

func (s *Service) Favorites(ctx context.Context, instrument string) ([]Chord, error) {
	return s.repo.Favorites(ctx, instrument)
}

// SetHidden esconde (ou mostra de novo) qualquer forma, sem apagar.
func (s *Service) SetHidden(ctx context.Context, id int64, hidden bool) (*Chord, error) {
	row, err := s.existingShape(ctx, id)
	if err != nil {
		return nil, err
	}
	if err := s.repo.SetHidden(ctx, id, hidden); err != nil {
		return nil, err
	}
	return s.ByID(ctx, row.ChordID)
}

// Restore devolve o acorde às formas originais do chords-db: apaga as atuais
// e carrega de novo as do arquivo embutido.
func (s *Service) Restore(ctx context.Context, chordID int64) (*Chord, error) {
	chord, err := s.ByID(ctx, chordID)
	if err != nil {
		return nil, err
	}
	seed, err := SeedShapes(chord.Instrument, chord.Root, chord.Suffix)
	if err != nil {
		return nil, err
	}
	if len(seed) == 0 {
		return nil, apperr.Conflict("Este acorde não vem do dicionário")
	}
	if err := s.repo.ReplaceShapes(ctx, chordID, seed); err != nil {
		return nil, err
	}
	return s.ByID(ctx, chordID)
}

func (s *Service) existingShape(ctx context.Context, id int64) (*ShapeRow, error) {
	row, err := s.repo.ShapeByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if row == nil {
		return nil, apperr.NotFound("Shape não encontrado")
	}
	return row, nil
}

func (s *Service) customShape(ctx context.Context, id int64) (*ShapeRow, error) {
	row, err := s.repo.ShapeByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if row == nil {
		return nil, apperr.NotFound("Shape não encontrado")
	}
	if !row.IsCustom {
		return nil, apperr.Conflict("Somente shapes próprios podem ser editados")
	}
	return row, nil
}
