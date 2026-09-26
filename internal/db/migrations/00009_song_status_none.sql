-- +goose NO TRANSACTION
-- +goose Up
-- Novo estado "sem status" (none) para músicas importadas em lote: o usuário
-- define depois. O SQLite não altera CHECK, então a tabela é recriada.
-- foreign_keys fica desligado durante a troca, senão o DROP TABLE songs
-- apagaria os links em cascata (por isso NO TRANSACTION: pragma não vale
-- dentro de transação).
PRAGMA foreign_keys = off;

CREATE TABLE songs_new (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  artist      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'none'
              CHECK (status IN ('none', 'want_to_learn', 'learning', 'learned')),
  notes       TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

INSERT INTO songs_new (id, title, artist, status, notes, search_text, created_at, updated_at)
SELECT id, title, artist, status, notes, search_text, created_at, updated_at FROM songs;

DROP TABLE songs;
ALTER TABLE songs_new RENAME TO songs;

PRAGMA foreign_keys = on;

-- +goose Down
PRAGMA foreign_keys = off;

CREATE TABLE songs_old (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  artist      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'learning'
              CHECK (status IN ('want_to_learn', 'learning', 'learned')),
  notes       TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

INSERT INTO songs_old (id, title, artist, status, notes, search_text, created_at, updated_at)
SELECT id, title, artist, CASE status WHEN 'none' THEN 'want_to_learn' ELSE status END,
       notes, search_text, created_at, updated_at FROM songs;

DROP TABLE songs;
ALTER TABLE songs_old RENAME TO songs;

PRAGMA foreign_keys = on;
