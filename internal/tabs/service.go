package tabs

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"agrega-musicas/internal/apperr"
)

const (
	maxTitle      = 200
	maxTuningName = 40
	minBPM        = 20
	maxBPM        = 300
	maxContent    = 1 << 20 // 1 MB
)

var notePattern = regexp.MustCompile(`^[A-G](#|b)?[0-8]$`)

type Service struct{ repo *Repository }

func NewService(repo *Repository) *Service { return &Service{repo: repo} }

func (s *Service) List(ctx context.Context) ([]ListItem, error) {
	return s.repo.List(ctx)
}

func (s *Service) Get(ctx context.Context, id int64) (Tab, error) {
	tab, err := s.repo.Get(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return Tab{}, apperr.NotFound("Tablatura não encontrada")
	}
	return tab, err
}

func (s *Service) Create(ctx context.Context, in Input) (Tab, error) {
	in, err := validate(in)
	if err != nil {
		return Tab{}, err
	}
	id, err := s.repo.Create(ctx, in)
	if err != nil {
		return Tab{}, err
	}
	return s.repo.Get(ctx, id)
}

func (s *Service) Update(ctx context.Context, id int64, in Input) (Tab, error) {
	in, err := validate(in)
	if err != nil {
		return Tab{}, err
	}
	if err := s.repo.Update(ctx, id, in); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Tab{}, apperr.NotFound("Tablatura não encontrada")
		}
		return Tab{}, err
	}
	return s.repo.Get(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id int64) error {
	if err := s.repo.Delete(ctx, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return apperr.NotFound("Tablatura não encontrada")
		}
		return err
	}
	return nil
}

// validate devolve a entrada já limpa (título sem espaços nas pontas).
func validate(in Input) (Input, error) {
	fields := map[string]string{}

	in.Title = strings.TrimSpace(in.Title)
	if n := utf8.RuneCountInString(in.Title); n < 1 || n > maxTitle {
		fields["title"] = "Informe um título de 1 a 200 caracteres"
	}

	// O instrumento manda no número de cordas (Etapa 22).
	in.Instrument = strings.TrimSpace(in.Instrument)
	if in.Instrument == "" {
		in.Instrument = InstrumentGuitar
	}
	cordas, conhecido := stringsPerInstrument[in.Instrument]
	if !conhecido {
		fields["instrument"] = "Use guitar, bass ou ukulele"
	}

	if conhecido && len(in.Tuning) != cordas {
		fields["tuning"] = fmt.Sprintf("A afinação precisa ter %d cordas", cordas)
	} else if conhecido {
		for _, note := range in.Tuning {
			if !notePattern.MatchString(note) {
				fields["tuning"] = "Use notas como E2, A#3 ou Db4"
				break
			}
		}
	}

	in.TuningName = strings.TrimSpace(in.TuningName)
	if n := utf8.RuneCountInString(in.TuningName); n < 1 || n > maxTuningName {
		fields["tuningName"] = "Informe o nome da afinação"
	}

	if in.BPM < minBPM || in.BPM > maxBPM {
		fields["bpm"] = "O BPM vai de 20 a 300"
	}

	if err := validateContent(in.Content); err != "" {
		fields["content"] = err
	}

	if len(fields) > 0 {
		return Input{}, apperr.Validation(fields)
	}
	return in, nil
}

// validateContent confere só o formato geral: o modelo das colunas é do front.
func validateContent(content json.RawMessage) string {
	if len(content) == 0 {
		return "Informe o conteúdo da tablatura"
	}
	if len(content) > maxContent {
		return "Conteúdo grande demais"
	}
	var doc struct {
		Version *int              `json:"version"`
		Staves  []json.RawMessage `json:"staves"`
	}
	if err := json.Unmarshal(content, &doc); err != nil {
		return "Conteúdo inválido"
	}
	if doc.Version == nil || *doc.Version != 1 {
		return "Versão do conteúdo desconhecida"
	}
	if doc.Staves == nil {
		return "Conteúdo sem staves"
	}
	return ""
}
