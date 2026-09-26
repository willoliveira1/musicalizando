package settings

import (
	"context"
	"log/slog"
	"slices"

	"agrega-musicas/internal/apperr"
)

// preference é uma preferência guardada como texto, com padrão e lista do que
// é aceito. Existe para não repetir, a cada chave nova, o mesmo vai-e-vem de
// "ler, validar, cair no padrão e avisar no log" — que já estava escrito
// quatro vezes quando a Etapa 18 chegou.
type preference struct {
	key     string
	def     string
	allowed []string
}

var (
	prefCifraClub = preference{
		key:     "sites.cifraclub_version",
		def:     CifraClubCurrent,
		allowed: []string{CifraClubCurrent, CifraClubLegacy},
	}
	prefDarkTheme = preference{
		key:     "sites.dark_theme",
		def:     DarkThemeOff,
		allowed: []string{DarkThemeOff, DarkThemeOn},
	}
	prefSpelling = preference{
		key:     "chords.spelling",
		def:     DefaultSpelling,
		allowed: []string{SpellingSharp, SpellingFlat},
	}
)

// get nunca falha por causa do conteúdo salvo: valor estragado no banco vira
// o padrão, com um aviso no log.
func (p preference) get(ctx context.Context, store *Store) (string, error) {
	raw, ok, err := store.Get(ctx, p.key)
	if err != nil {
		return "", err
	}
	if !ok {
		return p.def, nil
	}
	if !slices.Contains(p.allowed, raw) {
		slog.Warn("valor inválido em settings", "key", p.key, "value", raw)
		return p.def, nil
	}
	return raw, nil
}

// check recusa o que não está na lista, com o erro de validação da API.
func (p preference) check(value, field, message string) error {
	if !slices.Contains(p.allowed, value) {
		return apperr.Validation(map[string]string{field: message})
	}
	return nil
}

func (p preference) set(ctx context.Context, store *Store, value string) error {
	return store.Set(ctx, p.key, value)
}
