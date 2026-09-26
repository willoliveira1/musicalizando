package settings

// Como os nomes de acordes aparecem na tela: sustenido ou bemol.

import "context"

const (
	SpellingSharp   = "sharp"
	SpellingFlat    = "flat"
	DefaultSpelling = SpellingSharp
)

// ChordSpelling devolve a grafia escolhida; sem valor salvo (ou com valor
// inválido no banco), devolve sustenido.
func (s *Service) ChordSpelling(ctx context.Context) (ChordSpelling, error) {
	spelling, err := prefSpelling.get(ctx, s.store)
	if err != nil {
		return ChordSpelling{}, err
	}
	return ChordSpelling{Spelling: spelling}, nil
}

func (s *Service) SetChordSpelling(ctx context.Context, in ChordSpelling) (ChordSpelling, error) {
	if err := prefSpelling.check(in.Spelling, "spelling", "Use sharp ou flat"); err != nil {
		return ChordSpelling{}, err
	}
	if err := prefSpelling.set(ctx, s.store, in.Spelling); err != nil {
		return ChordSpelling{}, err
	}
	return in, nil
}
