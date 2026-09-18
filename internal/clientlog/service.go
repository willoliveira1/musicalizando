package clientlog

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"regexp"
	"sort"
	"unicode/utf8"

	"agrega-musicas/internal/apperr"
)

const (
	maxSession   = 64
	maxEntries   = 200
	maxEventLen  = 100
	maxFields    = 30
	maxFieldText = 4000
	maxTimeLen   = 40
)

var (
	eventPattern = regexp.MustCompile(`^[a-z0-9._]+$`)
	levels       = map[string]slog.Level{
		"debug": slog.LevelDebug,
		"info":  slog.LevelInfo,
		"warn":  slog.LevelWarn,
		"error": slog.LevelError,
	}
)

type Service struct{ logger *slog.Logger }

// NewService grava no logger informado; nil usa o logger padrão do slog no
// momento de cada gravação.
func NewService(logger *slog.Logger) *Service { return &Service{logger: logger} }

// Write valida o lote inteiro e só então grava cada entrada no nível pedido.
func (s *Service) Write(ctx context.Context, batch Batch) error {
	if err := validate(batch); err != nil {
		return err
	}
	logger := s.logger
	if logger == nil {
		logger = slog.Default()
	}
	for _, e := range batch.Entries {
		logger.LogAttrs(ctx, levels[e.Level], e.Event, attrs(batch.Session, e)...)
	}
	return nil
}

func validate(b Batch) error {
	fields := map[string]string{}
	if n := utf8.RuneCountInString(b.Session); n < 1 || n > maxSession {
		fields["session"] = fmt.Sprintf("Deve ter de 1 a %d caracteres", maxSession)
	}
	if n := len(b.Entries); n < 1 || n > maxEntries {
		fields["entries"] = fmt.Sprintf("Deve ter de 1 a %d entradas", maxEntries)
	}
	for i, e := range b.Entries {
		if _, ok := levels[e.Level]; !ok {
			fields[fmt.Sprintf("entries.%d.level", i)] = "Use debug, info, warn ou error"
		}
		if len(e.Event) < 1 || len(e.Event) > maxEventLen || !eventPattern.MatchString(e.Event) {
			fields[fmt.Sprintf("entries.%d.event", i)] = fmt.Sprintf("De 1 a %d caracteres, só a-z, 0-9, . e _", maxEventLen)
		}
		if len(e.Fields) > maxFields {
			fields[fmt.Sprintf("entries.%d.fields", i)] = fmt.Sprintf("No máximo %d campos", maxFields)
		}
	}
	if len(fields) > 0 {
		return apperr.Validation(fields)
	}
	return nil
}

func attrs(session string, e Entry) []slog.Attr {
	out := []slog.Attr{
		slog.String("source", "front"),
		slog.String("session", session),
		slog.String("front_time", truncate(e.Time, maxTimeLen)),
	}
	keys := make([]string, 0, len(e.Fields))
	for k := range e.Fields {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		out = append(out, fieldAttr(k, e.Fields[k]))
	}
	return out
}

// fieldAttr mantém texto, número e booleano; o resto vira o JSON dele.
func fieldAttr(key string, v any) slog.Attr {
	switch val := v.(type) {
	case string:
		return slog.String(key, truncate(val, maxFieldText))
	case bool:
		return slog.Bool(key, val)
	case float64:
		return slog.Float64(key, val)
	case nil:
		return slog.String(key, "null")
	default:
		data, err := json.Marshal(val)
		if err != nil {
			return slog.String(key, fmt.Sprint(val))
		}
		return slog.String(key, truncate(string(data), maxFieldText))
	}
}

func truncate(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	runes := []rune(s)
	return string(runes[:max]) + "…"
}
