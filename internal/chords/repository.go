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
func (r *Repository) GetByRootSuffix(ctx context.Context, instrument, root, suffix string, includeHidden bool) (*Chord, error) {
	return r.getOne(ctx, includeHidden, `
		SELECT id, instrument, root, suffix, name FROM chords
		WHERE instrument = ? AND root = ? AND suffix = ?
	`, instrument, root, suffix)
}

// GetByID devolve o acorde com os shapes, ou nil se não existir.
func (r *Repository) GetByID(ctx context.Context, id int64, includeHidden bool) (*Chord, error) {
	return r.getOne(ctx, includeHidden, `SELECT id, instrument, root, suffix, name FROM chords WHERE id = ?`, id)
}

func (r *Repository) getOne(ctx context.Context, includeHidden bool, query string, args ...any) (*Chord, error) {
	var c Chord
	err := r.db.QueryRowContext(ctx, query, args...).Scan(&c.ID, &c.Instrument, &c.Root, &c.Suffix, &c.Name)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	shapes, err := r.shapes(ctx, c.ID, includeHidden)
	if err != nil {
		return nil, err
	}
	c.Shapes = shapes
	return &c, nil
}

func (r *Repository) shapes(ctx context.Context, chordID int64, includeHidden bool) ([]Shape, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, frets, fingers, barres, (source = 'user' OR is_edited = 1), is_favorite, is_hidden
		FROM chord_shapes WHERE chord_id = ? AND (is_hidden = 0 OR ?) ORDER BY position, id
	`, chordID, includeHidden)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	shapes := []Shape{}
	for rows.Next() {
		var s Shape
		var frets, fingers, barres string
		if err := rows.Scan(&s.ID, &frets, &fingers, &barres, &s.IsCustom, &s.IsFavorite, &s.IsHidden); err != nil {
			return nil, err
		}
		if err := decodeShapeJSON(&s, frets, fingers, barres); err != nil {
			return nil, err
		}
		shapes = append(shapes, s)
	}
	return shapes, rows.Err()
}

// Search devolve até limit acordes (sem shapes) cujo search_name começa com
// prefix: o nome igual ao prefixo primeiro, depois os mais curtos.
func (r *Repository) Search(ctx context.Context, instrument, prefix string, limit int) ([]Chord, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, instrument, root, suffix, name FROM chords
		WHERE instrument = ? AND search_name LIKE ? ESCAPE '\'
		ORDER BY search_name = ? DESC, length(name), name
		LIMIT ?
	`, instrument, escapeLike(prefix)+"%", prefix, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []Chord{}
	for rows.Next() {
		var c Chord
		if err := rows.Scan(&c.ID, &c.Instrument, &c.Root, &c.Suffix, &c.Name); err != nil {
			return nil, err
		}
		items = append(items, c)
	}
	return items, rows.Err()
}

func decodeShapeJSON(s *Shape, frets, fingers, barres string) error {
	for _, f := range []struct {
		raw string
		dst *[]int
	}{{frets, &s.Frets}, {fingers, &s.Fingers}, {barres, &s.Barres}} {
		if err := json.Unmarshal([]byte(f.raw), f.dst); err != nil {
			return err
		}
	}
	return nil
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// ShapeRow são os dados de um shape para as regras de edição. IsCustom = "é
// sua": criada aqui ou uma do dicionário que você alterou.
type ShapeRow struct {
	ID       int64
	ChordID  int64
	IsCustom bool
	IsSeed   bool // veio do dicionário (mesmo que alterada)
}

// ShapeByID devolve o shape, ou nil se não existir.
func (r *Repository) ShapeByID(ctx context.Context, id int64) (*ShapeRow, error) {
	var row ShapeRow
	err := r.db.QueryRowContext(ctx, `
		SELECT id, chord_id, (source = 'user' OR is_edited = 1), source = 'seed'
		FROM chord_shapes WHERE id = ?
	`, id).
		Scan(&row.ID, &row.ChordID, &row.IsCustom, &row.IsSeed)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// CreateShape grava um shape próprio, criando o acorde se ele ainda não
// existir. Devolve o id do acorde.
func (r *Repository) CreateShape(ctx context.Context, instrument, root, suffix string, frets, fingers, barres []int) (int64, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	var chordID int64
	err = tx.QueryRowContext(ctx, `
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

	var position int
	if err := tx.QueryRowContext(ctx, `
		SELECT COALESCE(MAX(position), -1) + 1 FROM chord_shapes WHERE chord_id = ?
	`, chordID).Scan(&position); err != nil {
		return 0, err
	}

	if _, err := tx.ExecContext(ctx, `
		INSERT INTO chord_shapes (chord_id, frets, fingers, barres, position, source)
		VALUES (?, ?, ?, ?, ?, 'user')
	`, chordID, toJSON(frets), toJSON(fingers), toJSON(barres), position); err != nil {
		return 0, err
	}

	return chordID, tx.Commit()
}

// UpdateShape também marca a forma como sua: editar uma do dicionário passa a
// valer como forma própria (dá para voltar ao original pelo acorde). A forma
// segue sendo do dicionário (source = 'seed') com is_edited = 1, para a
// recarga saber que não deve mexer nela nem recriar a original ao lado.
func (r *Repository) UpdateShape(ctx context.Context, id int64, frets, fingers, barres []int) error {
	_, err := r.db.ExecContext(ctx, `
		UPDATE chord_shapes SET frets = ?, fingers = ?, barres = ?, is_edited = 1 WHERE id = ?
	`, toJSON(frets), toJSON(fingers), toJSON(barres), id)
	return err
}

func (r *Repository) SetHidden(ctx context.Context, id int64, hidden bool) error {
	_, err := r.db.ExecContext(ctx, `UPDATE chord_shapes SET is_hidden = ? WHERE id = ?`, hidden, id)
	return err
}

func (r *Repository) DeleteShape(ctx context.Context, id int64) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM chord_shapes WHERE id = ?`, id)
	return err
}

func (r *Repository) SetFavorite(ctx context.Context, id int64, favorite bool) error {
	_, err := r.db.ExecContext(ctx, `UPDATE chord_shapes SET is_favorite = ? WHERE id = ?`, favorite, id)
	return err
}

// Favorites devolve os acordes que têm shapes favoritos, cada um só com esses
// shapes, em ordem de nome.
func (r *Repository) Favorites(ctx context.Context, instrument string) ([]Chord, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT c.id, c.instrument, c.root, c.suffix, c.name,
		       s.id, s.frets, s.fingers, s.barres, (s.source = 'user' OR s.is_edited = 1), s.is_favorite, s.is_hidden
		FROM chords c
		JOIN chord_shapes s ON s.chord_id = c.id
		WHERE c.instrument = ? AND s.is_favorite = 1 AND s.is_hidden = 0
		ORDER BY c.name, s.position, s.id
	`, instrument)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []Chord{}
	for rows.Next() {
		var c Chord
		var s Shape
		var frets, fingers, barres string
		if err := rows.Scan(&c.ID, &c.Instrument, &c.Root, &c.Suffix, &c.Name, &s.ID, &frets, &fingers, &barres, &s.IsCustom, &s.IsFavorite, &s.IsHidden); err != nil {
			return nil, err
		}
		if err := decodeShapeJSON(&s, frets, fingers, barres); err != nil {
			return nil, err
		}
		if len(items) > 0 && items[len(items)-1].ID == c.ID {
			items[len(items)-1].Shapes = append(items[len(items)-1].Shapes, s)
			continue
		}
		c.Shapes = []Shape{s}
		items = append(items, c)
	}
	return items, rows.Err()
}

func toJSON(v []int) string {
	if v == nil {
		v = []int{}
	}
	data, _ := json.Marshal(v)
	return string(data)
}

// ReplaceShapes troca todas as formas de um acorde pelas informadas (usado
// para voltar ao dicionário original).
func (r *Repository) ReplaceShapes(ctx context.Context, chordID int64, shapes []SeedShape) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx, `DELETE FROM chord_shapes WHERE chord_id = ?`, chordID); err != nil {
		return err
	}
	for i, shape := range shapes {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO chord_shapes (chord_id, frets, fingers, barres, position, seed_position)
			VALUES (?, ?, ?, ?, ?, ?)
		`, chordID, toJSON(shape.Frets), toJSON(shape.Fingers), toJSON(shape.Barres), i, i); err != nil {
			return err
		}
	}
	return tx.Commit()
}
