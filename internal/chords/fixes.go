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
}

func fixKey(root, suffix string, position int) string {
	return fmt.Sprintf("%s|%s|%d", root, suffix, position)
}

// applyFix devolve a forma corrigida, ou a original quando não há correção.
func applyFix(root, suffix string, position int, frets, fingers, barres []int) ([]int, []int, []int) {
	fix, ok := shapeFixes[fixKey(root, suffix, position)]
	if !ok {
		return frets, fingers, barres
	}
	return fix.Frets, fix.Fingers, fix.Barres
}
