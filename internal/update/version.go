// Package update verifica as releases publicadas no GitHub e troca o
// musicalizando.exe pela versão nova, de preferência por patch binário
// (Etapa 31).
package update

import (
	"fmt"
	"strconv"
	"strings"
)

// Version é uma versão X.Y.Z do app.
type Version [3]int

// ParseVersion lê "1.15.0" ou "v1.15.0". Qualquer outra coisa (sufixo,
// número faltando, negativo) é recusada: tag fora do formato não é release
// do app.
func ParseVersion(s string) (Version, error) {
	var v Version
	partes := strings.Split(strings.TrimPrefix(strings.TrimSpace(s), "v"), ".")
	if len(partes) != 3 {
		return v, fmt.Errorf("versão fora do formato X.Y.Z: %q", s)
	}
	for i, p := range partes {
		n, err := strconv.Atoi(p)
		if err != nil || n < 0 || p != strconv.Itoa(n) {
			return v, fmt.Errorf("versão fora do formato X.Y.Z: %q", s)
		}
		v[i] = n
	}
	return v, nil
}

func (v Version) String() string { return fmt.Sprintf("%d.%d.%d", v[0], v[1], v[2]) }

// Compare devolve -1, 0 ou 1.
func (v Version) Compare(o Version) int {
	for i := range v {
		switch {
		case v[i] < o[i]:
			return -1
		case v[i] > o[i]:
			return 1
		}
	}
	return 0
}

// Newer diz se v é mais nova que o.
func (v Version) Newer(o Version) bool { return v.Compare(o) > 0 }
