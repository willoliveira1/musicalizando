package tabs

import (
	"context"
	"database/sql"
	"encoding/json"
)

type Repository struct{ db *sql.DB }

func NewRepository(db *sql.DB) *Repository { return &Repository{db: db} }

func (r *Repository) List(ctx context.Context) ([]ListItem, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, title, instrument, tuning_name, bpm, updated_at FROM tabs ORDER BY updated_at DESC, id DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []ListItem{}
	for rows.Next() {
		var item ListItem
		if err := rows.Scan(&item.ID, &item.Title, &item.Instrument, &item.TuningName, &item.BPM, &item.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// Get devolve a tablatura, ou sql.ErrNoRows se ela não existir.
func (r *Repository) Get(ctx context.Context, id int64) (Tab, error) {
	var tab Tab
	var tuning, content string
	err := r.db.QueryRowContext(ctx, `
		SELECT id, title, instrument, tuning, tuning_name, bpm, content, created_at, updated_at
		FROM tabs WHERE id = ?
	`, id).Scan(&tab.ID, &tab.Title, &tab.Instrument, &tuning, &tab.TuningName, &tab.BPM, &content, &tab.CreatedAt, &tab.UpdatedAt)
	if err != nil {
		return Tab{}, err
	}
	if err := json.Unmarshal([]byte(tuning), &tab.Tuning); err != nil {
		return Tab{}, err
	}
	tab.Content = json.RawMessage(content)
	return tab, nil
}

func (r *Repository) Create(ctx context.Context, in Input) (int64, error) {
	tuning, err := json.Marshal(in.Tuning)
	if err != nil {
		return 0, err
	}
	res, err := r.db.ExecContext(ctx, `
		INSERT INTO tabs (title, instrument, tuning, tuning_name, bpm, content) VALUES (?, ?, ?, ?, ?, ?)
	`, in.Title, in.Instrument, string(tuning), in.TuningName, in.BPM, string(in.Content))
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

// Update devolve sql.ErrNoRows se a tablatura não existir.
func (r *Repository) Update(ctx context.Context, id int64, in Input) error {
	tuning, err := json.Marshal(in.Tuning)
	if err != nil {
		return err
	}
	res, err := r.db.ExecContext(ctx, `
		UPDATE tabs
		SET title = ?, instrument = ?, tuning = ?, tuning_name = ?, bpm = ?, content = ?,
		    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
		WHERE id = ?
	`, in.Title, in.Instrument, string(tuning), in.TuningName, in.BPM, string(in.Content), id)
	if err != nil {
		return err
	}
	return affectedOrNoRows(res)
}

func (r *Repository) Delete(ctx context.Context, id int64) error {
	res, err := r.db.ExecContext(ctx, `DELETE FROM tabs WHERE id = ?`, id)
	if err != nil {
		return err
	}
	return affectedOrNoRows(res)
}

func affectedOrNoRows(res sql.Result) error {
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}
