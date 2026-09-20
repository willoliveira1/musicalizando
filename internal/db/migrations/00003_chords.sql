-- +goose Up
CREATE TABLE chords (
  id          INTEGER PRIMARY KEY,
  root        TEXT NOT NULL,  -- "C", "C#", "Eb"... (grafia do chords-db)
  suffix      TEXT NOT NULL,  -- "major", "minor", "7", "m7b5", "/E"...
  name        TEXT NOT NULL,  -- nome de exibição: "C", "Cm", "C7", "C/E"
  search_name TEXT NOT NULL,  -- lower(name)
  UNIQUE (root, suffix)
);

CREATE TABLE chord_shapes (
  id          INTEGER PRIMARY KEY,
  chord_id    INTEGER NOT NULL REFERENCES chords(id) ON DELETE CASCADE,
  frets       TEXT NOT NULL,              -- JSON [6 ints] ABSOLUTAS, índice 0 = 6ª corda, -1 = abafada
  fingers     TEXT NOT NULL,              -- JSON [6 ints] 0..4 (0 = sem dedo)
  barres      TEXT NOT NULL DEFAULT '[]', -- JSON [ints] casas ABSOLUTAS com pestana
  position    INTEGER NOT NULL DEFAULT 0, -- ordem de exibição
  is_custom   INTEGER NOT NULL DEFAULT 0,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE INDEX idx_chord_shapes_chord_id ON chord_shapes(chord_id);

-- +goose Down
DROP TABLE chord_shapes;
DROP TABLE chords;
