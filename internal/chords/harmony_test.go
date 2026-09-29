package chords

import (
	"fmt"
	"slices"
	"strings"
	"testing"
)

// Intervalos (semitons acima da tônica) dos tipos simples: são os que a
// conferência abaixo cobre. Os estendidos (9, 11, 13, alt) aceitam vozes com
// acréscimos e ficam de fora.
var simpleIntervals = map[string][]int{
	"major":   {0, 4, 7},
	"minor":   {0, 3, 7},
	"dim":     {0, 3, 6},
	"dim7":    {0, 3, 6, 9},
	"sus2":    {0, 2, 7},
	"sus4":    {0, 5, 7},
	"7sus4":   {0, 5, 7, 10},
	"aug":     {0, 4, 8},
	"6":       {0, 4, 7, 9},
	"7":       {0, 4, 7, 10},
	"7b5":     {0, 4, 6, 10},
	"aug7":    {0, 4, 8, 10},
	"maj7":    {0, 4, 7, 11},
	"maj7b5":  {0, 4, 6, 11},
	"maj7#5":  {0, 4, 8, 11},
	"m6":      {0, 3, 7, 9},
	"m7":      {0, 3, 7, 10},
	"m7b5":    {0, 3, 6, 10},
	"mmaj7":   {0, 3, 7, 11},
	"mmaj7b5": {0, 3, 6, 11},
	"add9":    {0, 2, 4, 7},
	"madd9":   {0, 2, 3, 7},
}

// Afinação de cada instrumento em MIDI, na ordem das cordas do dicionário.
// No ukulele o sol da 4ª corda é agudo (afinação reentrante).
var tuningMidiPorInstrumento = map[string][]int{
	InstrumentGuitar:  {40, 45, 50, 55, 59, 64}, // E2 A2 D3 G3 B3 E4
	InstrumentUkulele: {67, 60, 64, 69},         // G4 C4 E4 A4
}

// chordTones devolve as classes de nota que o acorde pode tocar e, nos
// invertidos, a nota que precisa estar no baixo.
func chordTones(root, suffix string) (tones map[int]bool, bass int, ok bool) {
	rootPitch := pitchClass(root)
	if intervals, simple := simpleIntervals[suffix]; simple {
		tones = map[int]bool{}
		for _, i := range intervals {
			tones[(rootPitch+i)%12] = true
		}
		return tones, -1, true
	}

	prefix, bassName, found := strings.Cut(suffix, "/")
	if !found || (prefix != "" && prefix != "m") {
		return nil, -1, false // estendido: fora desta conferência
	}
	base := simpleIntervals["major"]
	if prefix == "m" {
		base = simpleIntervals["minor"]
	}
	tones = map[int]bool{}
	for _, i := range base {
		tones[(rootPitch+i)%12] = true
	}
	bass = pitchClass(bassName)
	tones[bass] = true
	return tones, bass, true
}

func pitchClass(note string) int {
	names := []string{"C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"}
	return slices.Index(names, SharpRoot(note))
}

// O dicionário tinha formas que tocavam nota fora do acorde, ficavam sem a
// tônica ou erravam o baixo: 17 no violão (revisão de 2026-09-23) e 3 no
// ukulele (2026-09-27, as formas de Bmadd9, que eram as de Amadd9 copiadas
// sem transpor). As correções estão em fixes.go; este teste impede que voltem.
func TestEverySimpleShapeOnlyPlaysChordTones(t *testing.T) {
	for _, instrumento := range Instruments {
		t.Run(instrumento, func(t *testing.T) {
			conferirDicionario(t, instrumento)
		})
	}
}

func conferirDicionario(t *testing.T, instrumento string) {
	t.Helper()
	data, err := LoadSeed(instrumento)
	if err != nil {
		t.Fatalf("LoadSeed: %v", err)
	}
	tuningMidi := tuningMidiPorInstrumento[instrumento]

	conferidas := 0
	for _, c := range data.Ordered() {
		root, suffix := SharpRoot(c.Key), SharpSuffix(c.Suffix)
		tones, bass, ok := chordTones(root, suffix)
		if !ok {
			continue
		}

		for i, p := range c.Positions {
			frets, _, _ := applyFix(instrumento, root, suffix, i+1, absoluteAll(p.Frets, p.BaseFret), p.Fingers, absoluteAll(orEmpty(p.Barres), p.BaseFret))
			conferidas++

			var notas []int
			for s, fret := range frets {
				if fret >= 0 {
					notas = append(notas, (tuningMidi[s]+fret)%12)
				}
			}
			nome := fmt.Sprintf("%s posição %d (%v)", DisplayName(root, suffix), i+1, frets)

			for _, nota := range notas {
				if !tones[nota] {
					t.Errorf("%s toca uma nota fora do acorde", nome)
					break
				}
			}
			if !slices.Contains(notas, pitchClass(root)) {
				t.Errorf("%s não toca a tônica", nome)
			}
			if bass >= 0 && len(notas) > 0 && notas[0] != bass {
				t.Errorf("%s devia ter o baixo em %d", nome, bass)
			}
		}
	}

	if conferidas < 1000 {
		t.Errorf("só %d formas conferidas em %s; esperava mais de mil", conferidas, instrumento)
	}
}
