-- +goose NO TRANSACTION
-- +goose Up
-- Acordes por instrumento (Etapa 22): violão e ukulele. A chave única passa a
-- incluir o instrumento, e o SQLite não altera UNIQUE — a tabela é recriada.
--
-- foreign_keys desligado durante a troca, senão o DROP TABLE chords apagaria
-- as formas em cascata (por isso NO TRANSACTION: pragma não vale dentro de
-- transação).
PRAGMA foreign_keys = off;

CREATE TABLE chords_new (
  id          INTEGER PRIMARY KEY,
  instrument  TEXT NOT NULL DEFAULT 'guitar',
  root        TEXT NOT NULL,
  suffix      TEXT NOT NULL,
  name        TEXT NOT NULL,
  search_name TEXT NOT NULL,
  UNIQUE (instrument, root, suffix)
);

INSERT INTO chords_new (id, instrument, root, suffix, name, search_name)
SELECT id, 'guitar', root, suffix, name, search_name FROM chords;

DROP TABLE chords;
ALTER TABLE chords_new RENAME TO chords;

PRAGMA foreign_keys = on;

-- +goose Down
PRAGMA foreign_keys = off;

CREATE TABLE chords_old (
  id          INTEGER PRIMARY KEY,
  root        TEXT NOT NULL,
  suffix      TEXT NOT NULL,
  name        TEXT NOT NULL,
  search_name TEXT NOT NULL,
  UNIQUE (root, suffix)
);

INSERT INTO chords_old (id, root, suffix, name, search_name)
SELECT id, root, suffix, name, search_name FROM chords WHERE instrument = 'guitar';

DELETE FROM chord_shapes WHERE chord_id NOT IN (SELECT id FROM chords_old);
DROP TABLE chords;
ALTER TABLE chords_old RENAME TO chords;

PRAGMA foreign_keys = on;
