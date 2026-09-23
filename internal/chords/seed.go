package chords

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"
)

// chords-db 0.5.1 (MIT, ver seed/LICENSE-chords-db.txt).
//
//go:embed seed/guitar.json
var guitarJSON []byte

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
func LoadSeed() (*SeedData, error) {
	var data SeedData
	if err := json.Unmarshal(guitarJSON, &data); err != nil {
		return nil, fmt.Errorf("chords-db: %w", err)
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

// Seed carrega o chords-db no banco se ainda não houver acordes.
func Seed(ctx context.Context, db *sql.DB) error {
	var count int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM chords`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	data, err := LoadSeed()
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
			INSERT INTO chords (root, suffix, name, search_name) VALUES (?, ?, ?, ?)
		`, root, suffix, name, strings.ToLower(name))
		if err != nil {
			return fmt.Errorf("acorde %s: %w", name, err)
		}
		chordID, err := res.LastInsertId()
		if err != nil {
			return err
		}
		for i, p := range c.Positions {
			f, fg, br := applyFix(root, suffix, i+1, absoluteAll(p.Frets, p.BaseFret), p.Fingers, absoluteAll(orEmpty(p.Barres), p.BaseFret))
			frets, _ := json.Marshal(f)
			fingers, _ := json.Marshal(fg)
			barres, _ := json.Marshal(br)
			if _, err := tx.ExecContext(ctx, `
				INSERT INTO chord_shapes (chord_id, frets, fingers, barres, position) VALUES (?, ?, ?, ?, ?)
			`, chordID, string(frets), string(fingers), string(barres), i); err != nil {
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
func SeedShapes(root, suffix string) ([]SeedShape, error) {
	data, err := LoadSeed()
	if err != nil {
		return nil, err
	}
	for _, c := range data.Ordered() {
		if SharpRoot(c.Key) != root || SharpSuffix(c.Suffix) != suffix {
			continue
		}
		shapes := make([]SeedShape, 0, len(c.Positions))
		for i, p := range c.Positions {
			f, fg, br := applyFix(root, suffix, i+1, absoluteAll(p.Frets, p.BaseFret), p.Fingers, absoluteAll(orEmpty(p.Barres), p.BaseFret))
			shapes = append(shapes, SeedShape{Frets: f, Fingers: fg, Barres: br})
		}
		return shapes, nil
	}
	return nil, nil
}
