-- +goose Up
CREATE TABLE tabs (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  tuning      TEXT NOT NULL,                     -- JSON ["E2",...] índice 0 = 6ª corda
  tuning_name TEXT NOT NULL DEFAULT 'standard',  -- id do preset ou 'custom'
  bpm         INTEGER NOT NULL DEFAULT 80 CHECK (bpm BETWEEN 20 AND 300),
  content     TEXT NOT NULL,                     -- JSON TabDocument
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- +goose Down
DROP TABLE tabs;
