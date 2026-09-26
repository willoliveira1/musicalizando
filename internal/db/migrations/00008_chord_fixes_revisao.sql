-- +goose Up
-- Revisão das formas do dicionário (Etapa 15): 17 formas que tocavam nota fora
-- do acorde, ficavam sem tônica ou tinham o baixo errado. Apagar faz o
-- carregamento rodar de novo, já corrigido.
DELETE FROM chord_shapes;
DELETE FROM chords;

-- +goose Down
DELETE FROM chord_shapes;
DELETE FROM chords;
