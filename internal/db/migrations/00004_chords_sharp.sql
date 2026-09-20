-- +goose Up
-- O dicionário passa a usar só sustenidos (Eb → D#, Ab → G#, Bb → A#, /Bb → /A#).
-- Apagar os acordes faz o carregamento do chords-db rodar de novo, já com a
-- nova grafia (nesta etapa ainda não existem acordes criados pelo usuário).
DELETE FROM chord_shapes;
DELETE FROM chords;

-- +goose Down
DELETE FROM chord_shapes;
DELETE FROM chords;
