package songs

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

type Repository struct{ db *sql.DB }

func NewRepository(db *sql.DB) *Repository { return &Repository{db: db} }

// fields são os dados de uma música já validados, prontos para gravar.
type fields struct {
	Title      string
	Artist     string
	Status     string
	Genre      string
	Notes      string
	SearchText string
}

func (r *Repository) Create(ctx context.Context, f fields, links []linkRow) (int64, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	res, err := tx.ExecContext(ctx, `
		INSERT INTO songs (title, artist, status, genre, notes, search_text)
		VALUES (?, ?, ?, ?, ?, ?)
	`, f.Title, f.Artist, f.Status, f.Genre, f.Notes, f.SearchText)
	if err != nil {
		return 0, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}

	if err := insertLinks(ctx, tx, id, links); err != nil {
		return 0, err
	}

	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return id, nil
}

// Update substitui os dados e os links da música id. Retorna sql.ErrNoRows
// se a música não existir.
func (r *Repository) Update(ctx context.Context, id int64, f fields, links []linkRow) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	res, err := tx.ExecContext(ctx, `
		UPDATE songs
		SET title = ?, artist = ?, status = ?, genre = ?, notes = ?, search_text = ?,
		    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
		WHERE id = ?
	`, f.Title, f.Artist, f.Status, f.Genre, f.Notes, f.SearchText, id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}

	if _, err := tx.ExecContext(ctx, "DELETE FROM song_links WHERE song_id = ?", id); err != nil {
		return err
	}
	if err := insertLinks(ctx, tx, id, links); err != nil {
		return err
	}

	return tx.Commit()
}

func insertLinks(ctx context.Context, tx *sql.Tx, songID int64, links []linkRow) error {
	stmt, err := tx.PrepareContext(ctx, "INSERT INTO song_links (song_id, url, provider, position) VALUES (?, ?, ?, ?)")
	if err != nil {
		return err
	}
	defer stmt.Close()

	for i, l := range links {
		if _, err := stmt.ExecContext(ctx, songID, l.URL, l.Provider, i); err != nil {
			return err
		}
	}
	return nil
}

// Delete apaga a música id (os links são apagados em cascata pelo banco).
// Retorna sql.ErrNoRows se a música não existir.
func (r *Repository) Delete(ctx context.Context, id int64) error {
	res, err := r.db.ExecContext(ctx, "DELETE FROM songs WHERE id = ?", id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// Get retorna sql.ErrNoRows se a música não existir.
func (r *Repository) Get(ctx context.Context, id int64) (Song, error) {
	var s Song
	err := r.db.QueryRowContext(ctx, `
		SELECT id, title, artist, status, genre, notes, created_at, updated_at
		FROM songs WHERE id = ?
	`, id).Scan(&s.ID, &s.Title, &s.Artist, &s.Status, &s.Genre, &s.Notes, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		return Song{}, err
	}

	linksByID, err := r.linksFor(ctx, []int64{s.ID})
	if err != nil {
		return Song{}, err
	}
	s.Links = orEmpty(linksByID[s.ID])

	return s, nil
}

func (r *Repository) List(ctx context.Context, f Filter) ([]Song, error) {
	query := "SELECT id, title, artist, status, genre, notes, created_at, updated_at FROM songs"

	var conds []string
	var args []any
	if f.Q != "" {
		conds = append(conds, "search_text LIKE ?")
		args = append(args, "%"+f.Q+"%")
	}
	if f.Status != "" {
		conds = append(conds, "status = ?")
		args = append(args, f.Status)
	}
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += " ORDER BY " + sortClause(f.Sort, f.Dir)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	songList := []Song{}
	ids := []int64{}
	for rows.Next() {
		var s Song
		if err := rows.Scan(&s.ID, &s.Title, &s.Artist, &s.Status, &s.Genre, &s.Notes, &s.CreatedAt, &s.UpdatedAt); err != nil {
			return nil, err
		}
		songList = append(songList, s)
		ids = append(ids, s.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	linksByID, err := r.linksFor(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range songList {
		songList[i].Links = orEmpty(linksByID[songList[i].ID])
	}

	return songList, nil
}

// statusCase transforma a ordem do aprendizado num CASE do SQLite, para a
// ordem viver num lugar só (model.go) em vez de repetida aqui.
func statusCase() string {
	var b strings.Builder
	b.WriteString("CASE status")
	for i, status := range StatusOrder {
		fmt.Fprintf(&b, " WHEN '%s' THEN %d", status, i)
	}
	fmt.Fprintf(&b, " ELSE %d END", len(StatusOrder))
	return b.String()
}

// sortClause monta o ORDER BY da listagem. A tela ordena clicando nos
// cabeçalhos da tabela; valor desconhecido cai no padrão (artista, crescente).
// O desempate é sempre pelo nome da música.
func sortClause(sort, dir string) string {
	desc := dir == "desc"
	order := func(expr string) string {
		if desc {
			return expr + " DESC"
		}
		return expr + " ASC"
	}

	switch sort {
	case "title":
		return order("title COLLATE NOCASE")
	case "status":
		// Na ordem do aprendizado (StatusOrder), não em ordem alfabética.
		return order(statusCase()) + ", title COLLATE NOCASE"
	case "genre":
		// Sem estilo fica sempre no fim, nos dois sentidos.
		return "genre = '' ASC, " + order("genre COLLATE NOCASE") + ", title COLLATE NOCASE"
	default:
		return order("artist COLLATE NOCASE") + ", title COLLATE NOCASE"
	}
}

func (r *Repository) linksFor(ctx context.Context, ids []int64) (map[int64][]SongLink, error) {
	result := map[int64][]SongLink{}
	if len(ids) == 0 {
		return result, nil
	}

	placeholders := make([]string, len(ids))
	args := make([]any, len(ids))
	for i, id := range ids {
		placeholders[i] = "?"
		args[i] = id
	}

	query := fmt.Sprintf(
		"SELECT id, song_id, url, provider FROM song_links WHERE song_id IN (%s) ORDER BY song_id, position",
		strings.Join(placeholders, ","),
	)
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var l SongLink
		var songID int64
		if err := rows.Scan(&l.ID, &songID, &l.URL, &l.Provider); err != nil {
			return nil, err
		}
		result[songID] = append(result[songID], l)
	}
	return result, rows.Err()
}

func orEmpty(links []SongLink) []SongLink {
	if links == nil {
		return []SongLink{}
	}
	return links
}

// UpdateGenre troca só o estilo musical (menu da coluna Estilo). Devolve
// sql.ErrNoRows se a música não existir.
func (r *Repository) UpdateGenre(ctx context.Context, id int64, genre string) error {
	res, err := r.db.ExecContext(ctx, `
		UPDATE songs SET genre = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?
	`, genre, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// Genres lista os estilos já usados, sem repetir e sem o vazio, em ordem
// alfabética (sem diferenciar maiúsculas).
func (r *Repository) Genres(ctx context.Context) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT DISTINCT genre FROM songs WHERE genre <> '' ORDER BY genre COLLATE NOCASE
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	genres := []string{}
	for rows.Next() {
		var genre string
		if err := rows.Scan(&genre); err != nil {
			return nil, err
		}
		genres = append(genres, genre)
	}
	return genres, rows.Err()
}

// UpdateStatus troca só o status (a lista do Repertório muda pelo selo, sem
// abrir a edição completa). Devolve sql.ErrNoRows se a música não existir.
func (r *Repository) UpdateStatus(ctx context.Context, id int64, status string) error {
	res, err := r.db.ExecContext(ctx, `
		UPDATE songs SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?
	`, status, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// identity é o par título/artista de uma música. A equivalência entre
// grafias (acento, caixa, pontuação) é decidida em Go, com textnorm.Key: o
// SQLite não sabe tirar acento, e o repertório tem dezenas de linhas, não
// milhares.
type identity struct {
	ID     int64
	Title  string
	Artist string
}

// Identities lista título e artista de todas as músicas, para o serviço achar
// a equivalente de uma música que está entrando.
func (r *Repository) Identities(ctx context.Context) ([]identity, error) {
	rows, err := r.db.QueryContext(ctx, "SELECT id, title, artist FROM songs ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []identity{}
	for rows.Next() {
		var it identity
		if err := rows.Scan(&it.ID, &it.Title, &it.Artist); err != nil {
			return nil, err
		}
		list = append(list, it)
	}
	return list, rows.Err()
}

// AppendLinks acrescenta links no fim dos que a música já tem, sem mexer no
// resto. Devolve sql.ErrNoRows se a música não existir.
func (r *Repository) AppendLinks(ctx context.Context, id int64, links []linkRow) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	res, err := tx.ExecContext(ctx, `
		UPDATE songs SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?
	`, id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}

	var next int64
	if err := tx.QueryRowContext(ctx,
		"SELECT COALESCE(MAX(position) + 1, 0) FROM song_links WHERE song_id = ?", id,
	).Scan(&next); err != nil {
		return err
	}

	stmt, err := tx.PrepareContext(ctx,
		"INSERT INTO song_links (song_id, url, provider, position) VALUES (?, ?, ?, ?)")
	if err != nil {
		return err
	}
	defer stmt.Close()
	for i, l := range links {
		if _, err := stmt.ExecContext(ctx, id, l.URL, l.Provider, next+int64(i)); err != nil {
			return err
		}
	}

	return tx.Commit()
}

// Artists lista os artistas já cadastrados, sem repetir, para a grafia de um
// artista equivalente que já existe mandar na do que está entrando.
func (r *Repository) Artists(ctx context.Context) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT DISTINCT artist FROM songs WHERE artist <> '' ORDER BY artist COLLATE NOCASE
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	artists := []string{}
	for rows.Next() {
		var artist string
		if err := rows.Scan(&artist); err != nil {
			return nil, err
		}
		artists = append(artists, artist)
	}
	return artists, rows.Err()
}
