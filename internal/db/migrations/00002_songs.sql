-- +goose Up
CREATE TABLE songs (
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

CREATE TABLE song_links (
  id       INTEGER PRIMARY KEY,
  song_id  INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  url      TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'other'
           CHECK (provider IN ('cifraclub', 'songsterr', 'ultimateguitar', 'youtube', 'other')),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_song_links_song_id ON song_links(song_id);

-- +goose Down
DROP TABLE song_links;
DROP TABLE songs;
