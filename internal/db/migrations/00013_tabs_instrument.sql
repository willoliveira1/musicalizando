-- +goose Up
-- Instrumento da tablatura (Etapa 22): violão (6 cordas), baixo e ukulele (4).
-- As que já existem são de violão.
ALTER TABLE tabs ADD COLUMN instrument TEXT NOT NULL DEFAULT 'guitar';

-- +goose Down
ALTER TABLE tabs DROP COLUMN instrument;
