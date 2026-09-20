package chords

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
)

type Repository struct{ db *sql.DB }

func NewRepository(db *sql.DB) *Repository { return &Repository{db: db} }

// GetByRootSuffix devolve o acorde com os shapes, ou nil se não existir.
func (r *Repository) GetByRootSuffix(ctx context.Context, root, suffix string) (*Chord, error) {
	return r.getOne(ctx, `SELECT id, root, suffix, name FROM chords WHERE root = ? AND suffix = ?`, root, suffix)
}

// GetByID devolve o acorde com os shapes, ou nil se não existir.
func (r *Repository) GetByID(ctx context.Context, id int64) (*Chord, error) {
	return r.getOne(ctx, `SELECT id, root, suffix, name FROM chords WHERE id = ?`, id)
}

func (r *Repository) getOne(ctx context.Context, query string, args ...any) (*Chord, error) {
	var c Chord
	err := r.db.QueryRowContext(ctx, query, args...).Scan(&c.ID, &c.Root, &c.Suffix, &c.Name)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	shapes, err := r.shapes(ctx, c.ID)
	if err != nil {
		return nil, err
	}
	c.Shapes = shapes
	return &c, nil
}

func (r *Repository) shapes(ctx context.Context, chordID int64) ([]Shape, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, frets, fingers, barres, is_custom, is_favorite
		FROM chord_shapes WHERE chord_id = ? ORDER BY position, id
	`, chordID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	shapes := []Shape{}
	for rows.Next() {
		var s Shape
		var frets, fingers, barres string
		if err := rows.Scan(&s.ID, &frets, &fingers, &barres, &s.IsCustom, &s.IsFavorite); err != nil {
			return nil, err
		}
		for _, f := range []struct {
			raw string
			dst *[]int
		}{{frets, &s.Frets}, {fingers, &s.Fingers}, {barres, &s.Barres}} {
			if err := json.Unmarshal([]byte(f.raw), f.dst); err != nil {
				return nil, err
			}
		}
		shapes = append(shapes, s)
	}
	return shapes, rows.Err()
}

// Search devolve até limit acordes (sem shapes) cujo search_name começa com
// prefix: o nome igual ao prefixo primeiro, depois os mais curtos.
func (r *Repository) Search(ctx context.Context, prefix string, limit int) ([]Chord, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, root, suffix, name FROM chords
		WHERE search_name LIKE ? ESCAPE '\'
		ORDER BY search_name = ? DESC, length(name), name
		LIMIT ?
	`, escapeLike(prefix)+"%", prefix, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []Chord{}
	for rows.Next() {
		var c Chord
		if err := rows.Scan(&c.ID, &c.Root, &c.Suffix, &c.Name); err != nil {
			return nil, err
		}
		items = append(items, c)
	}
	return items, rows.Err()
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\`, `%`, `\%`, `_`, `\_`).Replace(s)
}
