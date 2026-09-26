-- +goose NO TRANSACTION
-- +goose Up
-- Tira o CHECK do status (Etapa 18). A lista de status passou a viver num
-- lugar só, em internal/songs (StatusOrder), que é quem valida na entrada da
-- API. O CHECK repetia essa lista aqui e cobrava caro: como o SQLite não
-- altera CHECK, cada estado novo obrigava a recriar a tabela inteira — foi o
-- que a 00009 teve de fazer para o "sem status".
--
-- foreign_keys desligado durante a troca, senão o DROP TABLE songs apagaria os
-- links em cascata (por isso NO TRANSACTION: pragma não vale dentro de
-- transação). O teste internal/db/migration_test.go prova que os links e o
-- estilo musical sobrevivem.
PRAGMA foreign_keys = off;

CREATE TABLE songs_new (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  artist      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'none',
  genre       TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

INSERT INTO songs_new (id, title, artist, status, genre, notes, search_text, created_at, updated_at)
SELECT id, title, artist, status, genre, notes, search_text, created_at, updated_at FROM songs;

DROP TABLE songs;
ALTER TABLE songs_new RENAME TO songs;

PRAGMA foreign_keys = on;

-- +goose Down
PRAGMA foreign_keys = off;

CREATE TABLE songs_old (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  artist      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'none'
              CHECK (status IN ('none', 'want_to_learn', 'learning', 'learned')),
  genre       TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

INSERT INTO songs_old (id, title, artist, status, genre, notes, search_text, created_at, updated_at)
SELECT id, title, artist, status, genre, notes, search_text, created_at, updated_at FROM songs;

DROP TABLE songs;
ALTER TABLE songs_old RENAME TO songs;

PRAGMA foreign_keys = on;
