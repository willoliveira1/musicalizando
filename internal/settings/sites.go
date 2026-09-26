package settings

// Preferências dos sites embutidos: versão do Cifra Club (Etapa 15) e tema
// escuro (Etapas 16 e 17).

import "context"

const (
	CifraClubCurrent = "current"
	CifraClubLegacy  = "legacy"

	DarkThemeOff = "off"
	DarkThemeOn  = "on"
)

// Sites devolve as preferências dos sites; valor estragado no banco volta ao padrão.
func (s *Service) Sites(ctx context.Context) (SiteSettings, error) {
	version, err := prefCifraClub.get(ctx, s.store)
	if err != nil {
		return SiteSettings{}, err
	}
	dark, err := prefDarkTheme.get(ctx, s.store)
	if err != nil {
		return SiteSettings{}, err
	}
	return SiteSettings{CifraClubVersion: version, DarkTheme: dark}, nil
}

func (s *Service) SetSites(ctx context.Context, in SiteSettings) (SiteSettings, error) {
	// Campo novo (Etapa 16): quem não manda nada fica com o padrão.
	if in.DarkTheme == "" {
		in.DarkTheme = DarkThemeOff
	}
	if err := prefCifraClub.check(in.CifraClubVersion, "cifraClubVersion", "Use current ou legacy"); err != nil {
		return SiteSettings{}, err
	}
	if err := prefDarkTheme.check(in.DarkTheme, "darkTheme", "Use on ou off"); err != nil {
		return SiteSettings{}, err
	}
	if err := prefCifraClub.set(ctx, s.store, in.CifraClubVersion); err != nil {
		return SiteSettings{}, err
	}
	if err := prefDarkTheme.set(ctx, s.store, in.DarkTheme); err != nil {
		return SiteSettings{}, err
	}
	return in, nil
}
