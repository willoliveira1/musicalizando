package chords

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

// chords-db 0.5.1 (MIT, ver seed/LICENSE-chords-db.txt). O baixo não está no
// chords-db e nem se usa na prática: baixista toca notas, não formas (Etapa 22).
//
//go:embed seed/guitar.json
var guitarJSON []byte

//go:embed seed/ukulele.json
var ukuleleJSON []byte

const (
	InstrumentGuitar  = "guitar"
	InstrumentUkulele = "ukulele"
)

// Instruments são os instrumentos que têm dicionário, na ordem em que a tela
// os oferece.
var Instruments = []string{InstrumentGuitar, InstrumentUkulele}

func ValidInstrument(instrument string) bool {
	return instrument == InstrumentGuitar || instrument == InstrumentUkulele
}

type SeedPosition struct {
	Frets    []int `json:"frets"` // relativas ao baseFret
	Fingers  []int `json:"fingers"`
	BaseFret int   `json:"baseFret"`
	Barres   []int `json:"barres"` // relativas ao baseFret
	MIDI     []int `json:"midi"`
}

type SeedChord struct {
	Key       string         `json:"key"` // "C#" (a chave do objeto é "Csharp")
	Suffix    string         `json:"suffix"`
	Positions []SeedPosition `json:"positions"`
}

type SeedData struct {
	Keys     []string               `json:"keys"`
	Suffixes []string               `json:"suffixes"`
	Chords   map[string][]SeedChord `json:"chords"`
}

// LoadSeed lê o JSON do chords-db embutido no binário.
func LoadSeed(instrument string) (*SeedData, error) {
	raw := guitarJSON
	if instrument == InstrumentUkulele {
		raw = ukuleleJSON
	}
	var data SeedData
	if err := json.Unmarshal(raw, &data); err != nil {
		return nil, fmt.Errorf("chords-db (%s): %w", instrument, err)
	}
	return &data, nil
}

// Ordered devolve os acordes na ordem das tônicas e, dentro de cada uma, na
// ordem do arquivo.
func (d *SeedData) Ordered() []SeedChord {
	var out []SeedChord
	for _, key := range d.Keys {
		out = append(out, d.Chords[objectKey(key)]...)
	}
	return out
}

// objectKey é a chave do objeto "chords" no JSON: "C#" → "Csharp".
func objectKey(key string) string {
	return strings.ReplaceAll(key, "#", "sharp")
}

// Absolute converte uma casa relativa ao baseFret em casa absoluta
// (0 = solta e -1 = abafada não mudam).
func Absolute(fret, baseFret int) int {
	if fret <= 0 {
		return fret
	}
	return fret + baseFret - 1
}

func absoluteAll(frets []int, baseFret int) []int {
	out := make([]int, len(frets))
	for i, f := range frets {
		out[i] = Absolute(f, baseFret)
	}
	return out
}

// Seed carrega os dicionários do chords-db que ainda não estiverem no banco
// (um por instrumento).
func Seed(ctx context.Context, db *sql.DB) error {
	for _, instrument := range Instruments {
		if err := seedInstrument(ctx, db, instrument); err != nil {
			return err
		}
	}
	return nil
}

func seedInstrument(ctx context.Context, db *sql.DB, instrument string) error {
	var count int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM chords WHERE instrument = ?`, instrument).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	data, err := LoadSeed(instrument)
	if err != nil {
		return err
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	for _, c := range data.Ordered() {
		// O dicionário guarda a grafia com sustenido (Eb → D#, /Bb → /A#).
		root, suffix := SharpRoot(c.Key), SharpSuffix(c.Suffix)
		name := DisplayName(root, suffix)
		res, err := tx.ExecContext(ctx, `
			INSERT INTO chords (instrument, root, suffix, name, search_name) VALUES (?, ?, ?, ?, ?)
		`, instrument, root, suffix, name, strings.ToLower(name))
		if err != nil {
			return fmt.Errorf("acorde %s: %w", name, err)
		}
		chordID, err := res.LastInsertId()
		if err != nil {
			return err
		}
		for i, p := range c.Positions {
			f, fg, br := applyFix(instrument, root, suffix, i+1, absoluteAll(p.Frets, p.BaseFret), p.Fingers, absoluteAll(orEmpty(p.Barres), p.BaseFret))
			frets, _ := json.Marshal(f)
			fingers, _ := json.Marshal(fg)
			barres, _ := json.Marshal(br)
			if _, err := tx.ExecContext(ctx, `
				INSERT INTO chord_shapes (chord_id, frets, fingers, barres, position, seed_position)
				VALUES (?, ?, ?, ?, ?, ?)
			`, chordID, string(frets), string(fingers), string(barres), i, i); err != nil {
				return fmt.Errorf("acorde %s, posição %d: %w", name, i, err)
			}
		}
	}
	return tx.Commit()
}

func orEmpty(v []int) []int {
	if v == nil {
		return []int{}
	}
	return v
}

// SeedShape é uma forma como ela vem do chords-db, já com casas absolutas.
type SeedShape struct {
	Frets   []int
	Fingers []int
	Barres  []int
}

// SeedShapes devolve as formas originais de um acorde (vazio se o acorde não
// existir no chords-db, por exemplo um criado pelo usuário).
func SeedShapes(instrument, root, suffix string) ([]SeedShape, error) {
	data, err := LoadSeed(instrument)
	if err != nil {
		return nil, err
	}
	for _, c := range data.Ordered() {
		if SharpRoot(c.Key) != root || SharpSuffix(c.Suffix) != suffix {
			continue
		}
		shapes := make([]SeedShape, 0, len(c.Positions))
		for i, p := range c.Positions {
			f, fg, br := applyFix(instrument, root, suffix, i+1, absoluteAll(p.Frets, p.BaseFret), p.Fingers, absoluteAll(orEmpty(p.Barres), p.BaseFret))
			shapes = append(shapes, SeedShape{Frets: f, Fingers: fg, Barres: br})
		}
		return shapes, nil
	}
	return nil, nil
}

// SyncSeed põe o dicionário do banco em dia com o chords-db embutido, sem
// apagar nada do usuário.
//
// Antes da Etapa 18, corrigir uma forma do dicionário era apagar a tabela
// inteira e semear de novo (migrations 00004, 00007 e 00008) — o que levava
// junto as formas próprias, as escondidas e as favoritas. Agora cada forma do
// dicionário é casada pelo par (acorde, seed_position):
//
//   - forma que mudou no arquivo     → atualizada no lugar (favorita/escondida ficam);
//   - forma que o usuário alterou    → intocada (is_edited = 1);
//   - posição nova no arquivo        → inserida;
//   - posição que sumiu do arquivo   → removida, se o usuário não tiver mexido nela;
//   - forma criada pelo usuário      → nunca tocada (source = 'user').
//
// Roda a cada início do app: comparar ~1.200 formas é barato e só escreve o
// que está diferente. Devolve quantas formas foram gravadas.
func SyncSeed(ctx context.Context, db *sql.DB) (int, error) {
	total := 0
	for _, instrument := range Instruments {
		n, err := syncInstrument(ctx, db, instrument)
		if err != nil {
			return 0, err
		}
		total += n
	}
	return total, nil
}

func syncInstrument(ctx context.Context, db *sql.DB, instrument string) (int, error) {
	data, err := LoadSeed(instrument)
	if err != nil {
		return 0, err
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	gravadas := 0
	for _, c := range data.Ordered() {
		root, suffix := SharpRoot(c.Key), SharpSuffix(c.Suffix)

		var chordID int64
		err := tx.QueryRowContext(ctx, `
			SELECT id FROM chords WHERE instrument = ? AND root = ? AND suffix = ?
		`, instrument, root, suffix).Scan(&chordID)
		if errors.Is(err, sql.ErrNoRows) {
			name := DisplayName(root, suffix)
			res, insErr := tx.ExecContext(ctx, `
				INSERT INTO chords (instrument, root, suffix, name, search_name) VALUES (?, ?, ?, ?, ?)
			`, instrument, root, suffix, name, strings.ToLower(name))
			if insErr != nil {
				return 0, insErr
			}
			if chordID, err = res.LastInsertId(); err != nil {
				return 0, err
			}
		} else if err != nil {
			return 0, err
		}

		existentes, err := seedRowsOf(ctx, tx, chordID)
		if err != nil {
			return 0, err
		}

		for i, p := range c.Positions {
			f, fg, br := applyFix(instrument, root, suffix, i+1, absoluteAll(p.Frets, p.BaseFret), p.Fingers, absoluteAll(orEmpty(p.Barres), p.BaseFret))
			frets, fingers, barres := toJSON(f), toJSON(fg), toJSON(br)

			atual, existe := existentes[i]
			switch {
			case !existe:
				if _, err := tx.ExecContext(ctx, `
					INSERT INTO chord_shapes (chord_id, frets, fingers, barres, position, seed_position)
					VALUES (?, ?, ?, ?, ?, ?)
				`, chordID, frets, fingers, barres, i, i); err != nil {
					return 0, err
				}
				gravadas++
			case atual.edited:
				// O usuário alterou esta forma: ela é dele agora.
			case atual.frets != frets || atual.fingers != fingers || atual.barres != barres:
				if _, err := tx.ExecContext(ctx, `
					UPDATE chord_shapes SET frets = ?, fingers = ?, barres = ? WHERE id = ?
				`, frets, fingers, barres, atual.id); err != nil {
					return 0, err
				}
				gravadas++
			}
			delete(existentes, i)
		}

		// Sobrou no banco o que não existe mais no arquivo.
		for _, sobra := range existentes {
			if sobra.edited {
				continue
			}
			if _, err := tx.ExecContext(ctx, `DELETE FROM chord_shapes WHERE id = ?`, sobra.id); err != nil {
				return 0, err
			}
			gravadas++
		}
	}

	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return gravadas, nil
}

type seedRow struct {
	id                     int64
	frets, fingers, barres string
	edited                 bool
}

func seedRowsOf(ctx context.Context, tx *sql.Tx, chordID int64) (map[int]seedRow, error) {
	rows, err := tx.QueryContext(ctx, `
		SELECT seed_position, id, frets, fingers, barres, is_edited
		FROM chord_shapes WHERE chord_id = ? AND source = 'seed' AND seed_position IS NOT NULL
	`, chordID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := map[int]seedRow{}
	for rows.Next() {
		var pos int
		var r seedRow
		if err := rows.Scan(&pos, &r.id, &r.frets, &r.fingers, &r.barres, &r.edited); err != nil {
			return nil, err
		}
		out[pos] = r
	}
	return out, rows.Err()
}
