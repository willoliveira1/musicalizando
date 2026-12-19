// Package delta gera e aplica o patch binário que leva um musicalizando.exe
// ao da versão seguinte (Etapa 31).
//
// O patch é uma sequência de instruções "copia N bytes do arquivo antigo a
// partir da posição P" e "insere estes bytes", compactada com flate. É a
// mesma ideia do delta do git, que na medição de 2026-12-19 levou um .exe de
// 22 MB ao seguinte com ~1 MB. Só a biblioteca padrão, sem dependência.
//
// Formato (versão 1):
//
//	"MUSPATCH" | 1 byte de versão | uvarint tamanho do antigo | uvarint tamanho do novo | flate(instruções)
//
// Instrução de cópia: byte 0 | varint deslocamento relativo ao fim da cópia
// anterior | uvarint tamanho. Instrução de inserção: byte 1 | uvarint tamanho
// | os bytes. O deslocamento relativo é quase sempre pequeno (o código novo
// fica perto de onde estava no antigo), e número pequeno compacta melhor.
package delta

import (
	"bufio"
	"bytes"
	"compress/flate"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
)

const (
	magic         = "MUSPATCH"
	formatVersion = 1

	opCopy   = 0
	opInsert = 1

	// block é o tamanho dos pedaços do arquivo antigo que entram no índice.
	block = 16
	// minPredicted é o mínimo para aceitar a cópia "continuando de onde a
	// anterior parou", que dispensa o índice: é o caso comum num executável,
	// onde uma mudança desloca alguns bytes e o resto segue igual.
	minPredicted = 8

	// maxSize limita o que o Apply aceita montar. O .exe tem 22 MB; um patch
	// que diga 1 GB está corrompido ou não é nosso.
	maxSize = 512 << 20
)

// ErrCorrupt é devolvido quando o patch está truncado, mal formado ou manda
// copiar algo fora do arquivo antigo.
var ErrCorrupt = errors.New("patch corrompido")

// ErrWrongBase é devolvido quando o patch não foi feito a partir deste
// arquivo antigo (tamanho diferente do registrado no patch).
var ErrWrongBase = errors.New("o patch não é para este arquivo")

// Diff gera o patch que transforma oldData em newData.
func Diff(oldData, newData []byte) ([]byte, error) {
	var ops bytes.Buffer
	enc := encoder{out: &ops}

	index := buildIndex(oldData)

	var (
		litStart   = 0 // começo dos bytes ainda não cobertos por cópia
		lastOldEnd = 0 // onde terminou a última cópia, no antigo
		lastNewEnd = 0 // e no novo
		h          uint32
		hashValid  bool
	)

	i := 0
	for i+block <= len(newData) {
		o, n := -1, 0

		// 1. Continuar de onde a última cópia parou, com o mesmo deslocamento.
		if p := lastOldEnd + (i - lastNewEnd); p >= 0 && p+minPredicted <= len(oldData) &&
			bytes.Equal(oldData[p:p+minPredicted], newData[i:i+minPredicted]) {
			o = p
		}

		// 2. Procurar o pedaço no índice do antigo.
		if o < 0 {
			if !hashValid {
				h = hashOf(newData[i : i+block])
				hashValid = true
			}
			if p, ok := index[h]; ok && bytes.Equal(oldData[p:int(p)+block], newData[i:i+block]) {
				o = int(p)
			}
		}

		if o < 0 {
			// Sem cópia aqui: anda um byte, rolando o hash.
			if hashValid && i+block < len(newData) {
				h = roll(h, newData[i], newData[i+block])
			} else {
				hashValid = false
			}
			i++
			continue
		}

		// Estende para frente...
		for o+n < len(oldData) && i+n < len(newData) && oldData[o+n] == newData[i+n] {
			n++
		}
		// ...e para trás, devolvendo bytes que iam virar inserção.
		for i > litStart && o > 0 && oldData[o-1] == newData[i-1] {
			i--
			o--
			n++
		}

		enc.insert(newData[litStart:i])
		enc.copy(o-lastOldEnd, n)
		i += n
		litStart = i
		lastOldEnd = o + n
		lastNewEnd = i
		hashValid = false
	}
	enc.insert(newData[litStart:])

	var out bytes.Buffer
	out.WriteString(magic)
	out.WriteByte(formatVersion)
	out.Write(binary.AppendUvarint(nil, uint64(len(oldData))))
	out.Write(binary.AppendUvarint(nil, uint64(len(newData))))

	fw, err := flate.NewWriter(&out, flate.BestCompression)
	if err != nil {
		return nil, err
	}
	if _, err := fw.Write(ops.Bytes()); err != nil {
		return nil, err
	}
	if err := fw.Close(); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

// Apply monta o arquivo novo a partir do antigo e do patch.
func Apply(oldData, patch []byte) ([]byte, error) {
	r := bytes.NewReader(patch)

	head := make([]byte, len(magic)+1)
	if _, err := io.ReadFull(r, head); err != nil || string(head[:len(magic)]) != magic {
		return nil, fmt.Errorf("%w: cabeçalho ausente", ErrCorrupt)
	}
	if head[len(magic)] != formatVersion {
		return nil, fmt.Errorf("%w: versão de formato %d desconhecida", ErrCorrupt, head[len(magic)])
	}
	oldSize, err := binary.ReadUvarint(r)
	if err != nil {
		return nil, fmt.Errorf("%w: tamanho do antigo", ErrCorrupt)
	}
	newSize, err := binary.ReadUvarint(r)
	if err != nil || newSize > maxSize {
		return nil, fmt.Errorf("%w: tamanho do novo", ErrCorrupt)
	}
	if oldSize != uint64(len(oldData)) {
		return nil, fmt.Errorf("%w: esperava %d bytes, o arquivo tem %d", ErrWrongBase, oldSize, len(oldData))
	}

	ops := bufio.NewReader(flate.NewReader(r))
	out := make([]byte, 0, newSize)
	lastOldEnd := 0

	for {
		op, err := ops.ReadByte()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("%w: %v", ErrCorrupt, err)
		}

		switch op {
		case opCopy:
			rel, err1 := binary.ReadVarint(ops)
			n, err2 := binary.ReadUvarint(ops)
			if err1 != nil || err2 != nil {
				return nil, fmt.Errorf("%w: cópia truncada", ErrCorrupt)
			}
			o := int64(lastOldEnd) + rel
			if o < 0 || n > uint64(len(oldData)) || o+int64(n) > int64(len(oldData)) ||
				uint64(len(out))+n > newSize {
				return nil, fmt.Errorf("%w: cópia fora do arquivo", ErrCorrupt)
			}
			out = append(out, oldData[o:o+int64(n)]...)
			lastOldEnd = int(o + int64(n))

		case opInsert:
			n, err := binary.ReadUvarint(ops)
			if err != nil || uint64(len(out))+n > newSize {
				return nil, fmt.Errorf("%w: inserção fora do tamanho", ErrCorrupt)
			}
			start := len(out)
			out = append(out, make([]byte, n)...)
			if _, err := io.ReadFull(ops, out[start:]); err != nil {
				return nil, fmt.Errorf("%w: inserção truncada", ErrCorrupt)
			}

		default:
			return nil, fmt.Errorf("%w: instrução %d desconhecida", ErrCorrupt, op)
		}
	}

	if uint64(len(out)) != newSize {
		return nil, fmt.Errorf("%w: montou %d bytes, esperava %d", ErrCorrupt, len(out), newSize)
	}
	return out, nil
}

type encoder struct{ out *bytes.Buffer }

func (e encoder) copy(rel, n int) {
	e.out.WriteByte(opCopy)
	e.out.Write(binary.AppendVarint(nil, int64(rel)))
	e.out.Write(binary.AppendUvarint(nil, uint64(n)))
}

func (e encoder) insert(b []byte) {
	if len(b) == 0 {
		return
	}
	e.out.WriteByte(opInsert)
	e.out.Write(binary.AppendUvarint(nil, uint64(len(b))))
	e.out.Write(b)
}

// Hash rolante polinomial (Rabin-Karp) sobre block bytes, em uint32: o
// estouro faz o papel do módulo.
const prime = 16777619

var primePow = func() uint32 {
	p := uint32(1)
	for i := 0; i < block-1; i++ {
		p *= prime
	}
	return p
}()

func hashOf(b []byte) uint32 {
	var h uint32
	for _, c := range b {
		h = h*prime + uint32(c)
	}
	return h
}

func roll(h uint32, out, in byte) uint32 {
	return (h-uint32(out)*primePow)*prime + uint32(in)
}

// buildIndex guarda a posição de cada pedaço alinhado do arquivo antigo. Em
// colisão fica o primeiro: o Diff confere os bytes antes de usar.
func buildIndex(oldData []byte) map[uint32]int32 {
	index := make(map[uint32]int32, len(oldData)/block)
	for p := 0; p+block <= len(oldData); p += block {
		h := hashOf(oldData[p : p+block])
		if _, ok := index[h]; !ok {
			index[h] = int32(p)
		}
	}
	return index
}
