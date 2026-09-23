-- +goose Up
-- Correções de formas combinadas com o usuário (Etapa 15). Apagar os acordes
-- faz o carregamento do chords-db rodar de novo, já corrigido. Formas próprias
-- e favoritos são refeitos do zero, como na 00004.
DELETE FROM chord_shapes;
DELETE FROM chords;

-- +goose Down
DELETE FROM chord_shapes;
DELETE FROM chords;
