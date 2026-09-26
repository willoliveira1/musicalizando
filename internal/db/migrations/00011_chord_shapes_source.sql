-- +goose Up
-- Separa o que veio do dicionário do que é do usuário (Etapa 18).
--
-- Até aqui, corrigir o dicionário era apagar tudo e recarregar (migrations
-- 00004, 00007 e 00008) — o que levava junto as formas próprias, as escondidas
-- e as favoritas. Com estas colunas, a recarga passa a casar forma por forma
-- (chord_id + seed_position) e nunca apaga o que é do usuário.
--
--   source        'seed' = veio do chords-db | 'user' = criada pelo usuário
--   seed_position posição da forma no chords-db (NULL para as criadas aqui)
--   is_edited     forma do dicionário que o usuário alterou: a recarga não mexe
--
-- is_custom sai: o que ele dizia ("esta forma é sua") vira source='user' OR
-- is_edited=1, que é o que a API continua expondo como isCustom.
ALTER TABLE chord_shapes ADD COLUMN source TEXT NOT NULL DEFAULT 'seed';
ALTER TABLE chord_shapes ADD COLUMN seed_position INTEGER;
ALTER TABLE chord_shapes ADD COLUMN is_edited INTEGER NOT NULL DEFAULT 0;

UPDATE chord_shapes SET seed_position = position WHERE is_custom = 0;
UPDATE chord_shapes SET source = 'user' WHERE is_custom = 1;

ALTER TABLE chord_shapes DROP COLUMN is_custom;

-- +goose Down
ALTER TABLE chord_shapes ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0;
UPDATE chord_shapes SET is_custom = 1 WHERE source = 'user' OR is_edited = 1;
ALTER TABLE chord_shapes DROP COLUMN is_edited;
ALTER TABLE chord_shapes DROP COLUMN seed_position;
ALTER TABLE chord_shapes DROP COLUMN source;
