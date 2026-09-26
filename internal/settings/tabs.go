package settings

// Limites de abas configuráveis pelo usuário (Etapa 5).

import (
	"context"
	"fmt"
	"log/slog"
	"strconv"

	"agrega-musicas/internal/apperr"
)

const (
	keyMaxOpen   = "tabs.max_open"
	keyMaxLoaded = "tabs.max_loaded"
	unlimited    = "unlimited"

	DefaultMaxOpen   = 10
	DefaultMaxLoaded = 5
	maxOpenCeiling   = 100
	maxLoadedCeiling = 20
)

func (s *Service) TabLimits(ctx context.Context) (TabLimits, error) {
	maxOpen := DefaultMaxOpen
	limits := TabLimits{MaxOpen: &maxOpen, MaxLoaded: DefaultMaxLoaded}

	raw, ok, err := s.store.Get(ctx, keyMaxOpen)
	if err != nil {
		return TabLimits{}, err
	}
	if ok {
		if raw == unlimited {
			limits.MaxOpen = nil
		} else if n, convErr := strconv.Atoi(raw); convErr == nil {
			limits.MaxOpen = &n
		} else {
			slog.Warn("valor inválido em settings", "key", keyMaxOpen, "value", raw)
		}
	}

	raw, ok, err = s.store.Get(ctx, keyMaxLoaded)
	if err != nil {
		return TabLimits{}, err
	}
	if ok {
		if n, convErr := strconv.Atoi(raw); convErr == nil {
			limits.MaxLoaded = n
		} else {
			slog.Warn("valor inválido em settings", "key", keyMaxLoaded, "value", raw)
		}
	}

	return limits, nil
}

func (s *Service) SetTabLimits(ctx context.Context, in TabLimits) (TabLimits, error) {
	if fields := validateTabLimits(in); len(fields) > 0 {
		return TabLimits{}, apperr.Validation(fields)
	}

	maxOpen := unlimited
	if in.MaxOpen != nil {
		maxOpen = strconv.Itoa(*in.MaxOpen)
	}
	if err := s.store.Set(ctx, keyMaxOpen, maxOpen); err != nil {
		return TabLimits{}, err
	}
	if err := s.store.Set(ctx, keyMaxLoaded, strconv.Itoa(in.MaxLoaded)); err != nil {
		return TabLimits{}, err
	}
	return in, nil
}

func validateTabLimits(in TabLimits) map[string]string {
	fields := map[string]string{}
	if in.MaxOpen != nil && (*in.MaxOpen < 1 || *in.MaxOpen > maxOpenCeiling) {
		fields["maxOpen"] = fmt.Sprintf("Deve ser de 1 a %d", maxOpenCeiling)
	}
	switch {
	case in.MaxLoaded < 1 || in.MaxLoaded > maxLoadedCeiling:
		fields["maxLoaded"] = fmt.Sprintf("Deve ser de 1 a %d", maxLoadedCeiling)
	case in.MaxOpen != nil && fields["maxOpen"] == "" && in.MaxLoaded > *in.MaxOpen:
		fields["maxLoaded"] = "Não pode ser maior que o máximo de abas abertas"
	}
	return fields
}
