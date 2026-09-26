package db

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/pressly/goose/v3"
)

// A migration 00009 recria a tabela songs para aceitar o status "none". Se o
// foreign_keys estiver ligado na hora do DROP, o SQLite apaga os links em
// cascata — este teste existe para isso nunca passar despercebido.
func TestStatusNoneMigrationKeepsLinks(t *testing.T) {
	path := filepath.Join(t.TempDir(), "data.db")
	sqlDB, err := sql.Open("sqlite", path+pragmas)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer sqlDB.Close()
	sqlDB.SetMaxOpenConns(1)

	goose.SetBaseFS(migrationsFS)
	goose.SetLogger(goose.NopLogger())
	if err := goose.SetDialect("sqlite3"); err != nil {
		t.Fatalf("dialect: %v", err)
	}

	// Estado anterior à mudança do status.
	if err := goose.UpTo(sqlDB, "migrations", 8); err != nil {
		t.Fatalf("migrations até a 8: %v", err)
	}
	if _, err := sqlDB.Exec(`INSERT INTO songs (id, title, artist, status) VALUES (1, 'Wonderwall', 'Oasis', 'learning')`); err != nil {
		t.Fatalf("insert música: %v", err)
	}
	if _, err := sqlDB.Exec(`INSERT INTO song_links (song_id, url, provider) VALUES (1, 'https://www.cifraclub.com.br/oasis/wonderwall/', 'cifraclub')`); err != nil {
		t.Fatalf("insert link: %v", err)
	}

	if err := goose.Up(sqlDB, "migrations"); err != nil {
		t.Fatalf("migrations restantes: %v", err)
	}

	var links int
	if err := sqlDB.QueryRow(`SELECT COUNT(*) FROM song_links WHERE song_id = 1`).Scan(&links); err != nil {
		t.Fatal(err)
	}
	if links != 1 {
		t.Errorf("links depois da migration = %d, want 1 (a cascata apagou)", links)
	}

	var title, status string
	if err := sqlDB.QueryRow(`SELECT title, status FROM songs WHERE id = 1`).Scan(&title, &status); err != nil {
		t.Fatal(err)
	}
	if title != "Wonderwall" || status != "learning" {
		t.Errorf("música depois da migration = %q/%q", title, status)
	}

	// O estado novo passa a ser aceito.
	if _, err := sqlDB.Exec(`UPDATE songs SET status = 'none' WHERE id = 1`); err != nil {
		t.Errorf("status none deveria ser aceito: %v", err)
	}
	if _, err := sqlDB.Exec(`UPDATE songs SET status = 'qualquer' WHERE id = 1`); err == nil {
		t.Errorf("status inventado deveria ser recusado")
	}
}
