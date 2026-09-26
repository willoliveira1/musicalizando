-- +goose Up
-- Estilo musical da música (Etapa 16). String vazia = sem estilo, que é como
-- ficam as músicas já cadastradas (inclusive as importadas em lote).
ALTER TABLE songs ADD COLUMN genre TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE songs DROP COLUMN genre;
