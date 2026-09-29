package chords

import "fmt"

// Correções nossas em cima do chords-db, combinadas com o usuário. A chave é
// "root|suffix|posição" (posição começa em 1, como aparece na tela).
type shapeFix struct {
	Frets   []int
	Fingers []int
	Barres  []int
}

var shapeFixes = map[string]shapeFix{
	// C maior na 3ª casa: a 6ª corda solta (Mi) é a terça do acorde e soa bem.
	"C|major|2": {
		Frets:   []int{0, 3, 5, 5, 5, 3},
		Fingers: []int{0, 1, 2, 3, 4, 1},
		Barres:  []int{3},
	},
	// C# maior na 4ª casa: a 6ª corda fica abafada (solta soaria Mi natural,
	// que é a terça menor de C# e mudaria o acorde). Decidido com o usuário.
	"C#|major|2": {
		Frets:   []int{-1, 4, 6, 6, 6, 4},
		Fingers: []int{0, 1, 2, 3, 4, 1},
		Barres:  []int{4},
	},
	// D maior na 5ª casa: a 6ª corda abafada (o Lá dobrado embaixo embolava).
	"D|major|3": {
		Frets:   []int{-1, 5, 7, 7, 7, 5},
		Fingers: []int{0, 1, 2, 3, 4, 1},
		Barres:  []int{5},
	},

	// Formas do chords-db que tocavam nota fora do acorde, ficavam sem a tônica
	// num acorde simples ou tinham o baixo errado. Revisadas em 2026-09-23 e
	// aprovadas pelo usuário; cada uma foi trocada por uma forma correta do
	// mesmo tipo, transposta e escolhida na mesma região do braço.
	// C#aug posição 1: nota fora do acorde: F# (4ª corda), B (3ª corda), F# (1ª corda).
	// Era x44422; agora a forma de C aug, transposta.
	"C#|aug|1": {
		Frets:   []int{-1, 4, 3, 2, 2, -1},
		Fingers: []int{0, 3, 2, 1, 1, 0},
		Barres:  []int{2},
	},
	// C#aug posição 2: nota fora do acorde: G# (6ª corda), G# (4ª corda), B (3ª corda), F# (2ª corda), G# (1ª corda).
	// Era 446474; agora a forma de C aug, transposta.
	"C#|aug|2": {
		Frets:   []int{-1, 4, 7, 6, 6, -1},
		Fingers: []int{0, 1, 4, 2, 3, 0},
		Barres:  []int{},
	},
	// C#7b5 posição 4: nota fora do acorde: D (4ª corda), G# (3ª corda), C (2ª corda), F# (1ª corda); sem a tônica.
	// Era xx(12)(13)(13)(14); agora a forma de C 7b5, transposta.
	"C#|7b5|4": {
		Frets:   []int{-1, -1, 11, 12, 12, 13},
		Fingers: []int{0, 0, 1, 2, 3, 4},
		Barres:  []int{},
	},
	// Dmmaj7 posição 2: nota fora do acorde: E (1ª corda).
	// Era x53220; agora a forma de C# mmaj7, transposta.
	"D|mmaj7|2": {
		Frets:   []int{-1, 5, 3, 2, 2, -1},
		Fingers: []int{0, 4, 2, 1, 1, 0},
		Barres:  []int{2},
	},
	// D#7b5 posição 3: nota fora do acorde: A# (1ª corda).
	// Era x67686; agora a forma de C 7b5, transposta.
	"D#|7b5|3": {
		Frets:   []int{-1, 6, 7, 6, 8, -1},
		Fingers: []int{0, 1, 2, 1, 3, 0},
		Barres:  []int{6},
	},
	// D#maj7b5 posição 2: nota fora do acorde: A# (1ª corda).
	// Era x67786; agora a forma de C maj7b5, transposta.
	"D#|maj7b5|2": {
		Frets:   []int{-1, 6, 7, 7, 8, -1},
		Fingers: []int{0, 1, 2, 3, 4, 0},
		Barres:  []int{},
	},
	// Emadd9 posição 1: nota fora do acorde: F (4ª corda), G# (3ª corda), C (2ª corda); sem a tônica.
	// Era xx3113; agora a forma de D# madd9, transposta.
	"E|madd9|1": {
		Frets:   []int{-1, -1, 5, 4, 5, 2},
		Fingers: []int{0, 0, 3, 2, 4, 1},
		Barres:  []int{},
	},
	// Emadd9 posição 2: nota fora do acorde: F (5ª corda), G# (4ª corda), C (3ª corda); sem a tônica.
	// Era x8658x; agora a forma de D# madd9, transposta.
	"E|madd9|2": {
		Frets:   []int{-1, 7, 5, -1, 7, 7},
		Fingers: []int{0, 2, 1, 0, 3, 4},
		Barres:  []int{},
	},
	// Emadd9 posição 3: nota fora do acorde: F (5ª corda), G# (4ª corda), F (2ª corda), C (1ª corda); sem a tônica.
	// Era x86068; agora a forma de A# madd9, transposta.
	"E|madd9|3": {
		Frets:   []int{-1, 10, 9, 9, 7, -1},
		Fingers: []int{0, 4, 2, 3, 1, 0},
		Barres:  []int{},
	},
	// Emadd9 posição 4: nota fora do acorde: F (5ª corda), C (4ª corda), G# (2ª corda), C (1ª corda); sem a tônica.
	// Era x8(10)098; agora a forma de G# madd9, transposta.
	"E|madd9|4": {
		Frets:   []int{12, 10, -1, 11, 12, -1},
		Fingers: []int{3, 1, 0, 2, 4, 0},
		Barres:  []int{},
	},
	// F/A posição 3: nota fora do acorde: E (1ª corda).
	// Era 533560; agora a forma de F /A, transposta.
	"F|/A|3": {
		Frets:   []int{5, 3, 3, 2, -1, -1},
		Fingers: []int{4, 2, 3, 1, 0, 0},
		Barres:  []int{},
	},
	// Gadd9 posição 2: nota fora do acorde: F (4ª corda), C (2ª corda), G# (1ª corda); sem a tônica.
	// Era xx3214; agora a forma de C# add9, transposta.
	"G|add9|2": {
		Frets:   []int{3, 2, -1, 2, 3, -1},
		Fingers: []int{3, 1, 0, 2, 4, 0},
		Barres:  []int{},
	},
	// G#maj7b5 posição 3: nota fora do acorde: E (6ª corda), A (5ª corda).
	// Era 006788; agora a forma de C maj7b5, transposta.
	"G#|maj7b5|3": {
		Frets:   []int{-1, -1, 6, 7, 8, 8},
		Fingers: []int{0, 0, 1, 2, 3, 4},
		Barres:  []int{},
	},
	// Adim posição 2: nota fora do acorde: B (3ª corda), D (2ª corda).
	// Era 53x43x; agora a forma de C dim, transposta.
	"A|dim|2": {
		Frets:   []int{5, 3, -1, 5, 4, -1},
		Fingers: []int{3, 1, 0, 4, 2, 0},
		Barres:  []int{},
	},
	// Am/G# posição 1: nota fora do acorde: F# (4ª corda); o baixo devia ser G# e é F#.
	// Era xx4555; agora a forma de A m/G#, transposta.
	"A|m/G#|1": {
		Frets:   []int{4, 3, 2, 5, 5, 5},
		Fingers: []int{3, 2, 1, 4, 4, 4},
		Barres:  []int{5},
	},
	// A#6 posição 4: nota fora do acorde: C# (4ª corda), F# (3ª corda), A (2ª corda).
	// Era x(13)(11)(11)(10)x; agora a forma de C# 6, transposta.
	"A#|6|4": {
		Frets:   []int{-1, 13, 12, 12, 11, -1},
		Fingers: []int{0, 4, 2, 3, 1, 0},
		Barres:  []int{},
	},
	// Baug posição 4: nota fora do acorde: E (1ª corda).
	// Era x(14)(13)(12)(12)0; agora a forma de C aug, transposta.
	"B|aug|4": {
		Frets:   []int{-1, 14, 13, 12, 12, -1},
		Fingers: []int{0, 3, 2, 1, 1, 0},
		Barres:  []int{12},
	},
}

// Ukulele: as três formas de Bmadd9 do chords-db são as de Amadd9 copiadas
// sem transpor (tocam lá menor com nona). Conferido na varredura de
// 2026-09-27, que achou só isto em 1.044 formas, e aprovado pelo usuário: a
// mesma forma, dois trastes acima.
var ukuleleFixes = map[string]shapeFix{
	// [2 0 0 2] → [4 2 2 4]: si, ré, fá# e a nona dó#.
	"B|madd9|1": {
		Frets:   []int{4, 2, 2, 4},
		Fingers: []int{3, 1, 1, 4},
		Barres:  []int{},
	},
	// [5 4 5 2] → [7 6 7 4].
	"B|madd9|2": {
		Frets:   []int{7, 6, 7, 4},
		Fingers: []int{3, 2, 4, 1},
		Barres:  []int{},
	},
	// [4 4 5 3] → [6 6 7 5].
	"B|madd9|3": {
		Frets:   []int{6, 6, 7, 5},
		Fingers: []int{2, 2, 3, 1},
		Barres:  []int{},
	},
}

func fixesFor(instrument string) map[string]shapeFix {
	if instrument == InstrumentUkulele {
		return ukuleleFixes
	}
	return shapeFixes
}

func fixKey(root, suffix string, position int) string {
	return fmt.Sprintf("%s|%s|%d", root, suffix, position)
}

// applyFix devolve a forma corrigida, ou a original quando não há correção.
// Cada instrumento tem a sua lista: 20 formas no violão (Etapa 15) e 3 no
// ukulele (Etapa 23), todas achadas pela mesma varredura harmônica.
func applyFix(instrument, root, suffix string, position int, frets, fingers, barres []int) ([]int, []int, []int) {
	fix, ok := fixesFor(instrument)[fixKey(root, suffix, position)]
	if !ok {
		return frets, fingers, barres
	}
	return fix.Frets, fix.Fingers, fix.Barres
}
