import { ActionIcon, Badge, Card, Group, Menu, Stack, Text } from "@mantine/core";
import {
  IconArrowBackUp,
  IconDotsVertical,
  IconEye,
  IconEyeOff,
  IconPencil,
  IconPlayerPlay,
  IconStar,
  IconStarFilled,
  IconTrash,
} from "@tabler/icons-react";
import type { Chord, ChordShape } from "../../api/chords";
import { analyzeShape } from "../../lib/chords/analyze";
import { displayChordName, type Spelling } from "../../lib/chords/spelling";
import { ChordDiagram } from "./ChordDiagram";

export type ViewMode = "diagram" | "combined";

type ChordShapeCardProps = {
  // Afinação do instrumento (Etapa 22): as notas e os intervalos saem dela.
  tuning?: string[];
  chord: Chord;
  shape: ChordShape;
  position: number; // 1, 2, 3...
  mode: ViewMode;
  spelling: Spelling;
  showChordName?: boolean; // em "Só favoritos", o nome fica acima do diagrama
  onToggleFavorite: (shape: ChordShape) => void;
  onEdit: (shape: ChordShape) => void;
  onDelete: (shape: ChordShape) => void;
  onPlay: (shape: ChordShape) => void;
  onToggleHidden: (shape: ChordShape) => void;
  onRestore: (chord: Chord) => void;
  playLoading?: boolean;
};

// Um shape do acorde: só o diagrama, ou o diagrama com as notas e os
// intervalos sob as cordas (visão combinada).
export function ChordShapeCard({
  chord,
  shape,
  position,
  mode,
  spelling,
  tuning,
  showChordName = false,
  onToggleFavorite,
  onEdit,
  onDelete,
  onPlay,
  onToggleHidden,
  onRestore,
  playLoading = false,
}: ChordShapeCardProps) {
  const name = displayChordName(chord.name, spelling);
  const analysis = mode === "combined" ? analyzeShape(shape.frets, chord.root, chord.suffix, spelling, tuning) : null;

  return (
    <Card withBorder padding="sm">
      <Stack align="center" gap={6}>
        <Group justify="space-between" w="100%" wrap="nowrap" gap={4}>
          <Group gap={4} wrap="nowrap">
            {showChordName && (
              <Text fw={600} size="sm">
                {name}
              </Text>
            )}
            {shape.isCustom && (
              <Badge size="xs" variant="light">
                Meu
              </Badge>
            )}
            {shape.isHidden && (
              <Badge size="xs" variant="light" color="gray">
                Escondida
              </Badge>
            )}
          </Group>
          <Group gap={0} wrap="nowrap">
            <ActionIcon
              variant="subtle"
              color="gray"
              aria-label={`Tocar ${name}`}
              loading={playLoading}
              onClick={() => onPlay(shape)}
            >
              <IconPlayerPlay size={16} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              color={shape.isFavorite ? "yellow" : "gray"}
              aria-label={shape.isFavorite ? `Remover dos favoritos ${name}` : `Favoritar ${name}`}
              onClick={() => onToggleFavorite(shape)}
            >
              {shape.isFavorite ? <IconStarFilled size={16} /> : <IconStar size={16} />}
            </ActionIcon>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" aria-label="Opções do shape">
                  <IconDotsVertical size={16} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => onEdit(shape)}>
                  Editar
                </Menu.Item>
                <Menu.Item
                  leftSection={shape.isHidden ? <IconEye size={14} /> : <IconEyeOff size={14} />}
                  onClick={() => onToggleHidden(shape)}
                >
                  {shape.isHidden ? "Mostrar" : "Esconder"}
                </Menu.Item>
                {shape.isCustom && (
                  <Menu.Item leftSection={<IconArrowBackUp size={14} />} onClick={() => onRestore(chord)}>
                    Voltar ao original
                  </Menu.Item>
                )}
                {shape.isCustom && (
                  <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => onDelete(shape)}>
                    Excluir
                  </Menu.Item>
                )}
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>

        <ChordDiagram
          frets={shape.frets}
          fingers={shape.fingers}
          barres={shape.barres}
          size="md"
          showFingers
          title={name}
          bottomRows={
            analysis
              ? [analysis.strings.map((s) => s?.note ?? ""), analysis.strings.map((s) => s?.interval ?? "")]
              : undefined
          }
          highlightRoot={analysis ? analysis.strings.map((s) => s?.interval === "1") : undefined}
        />
        {analysis && (
          <Text size="sm" ta="center">
            Notas: {analysis.chordNotes.join(" · ")}
          </Text>
        )}
        <Text size="sm" c="dimmed">
          Posição {position}
        </Text>
      </Stack>
    </Card>
  );
}
