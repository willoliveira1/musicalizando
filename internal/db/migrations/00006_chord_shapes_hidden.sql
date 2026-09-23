-- +goose Up
-- Permite esconder uma forma do dicionário sem apagar (Etapa 15).
ALTER TABLE chord_shapes ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0;

-- +goose Down
ALTER TABLE chord_shapes DROP COLUMN is_hidden;
