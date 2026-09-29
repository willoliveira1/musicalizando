import {
  Autocomplete,
  Button,
  Chip,
  Group,
  ScrollArea,
  SegmentedControl,
  Select,
  Modal,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Title,
} from "@mantine/core";
import { useDebouncedValue, useDisclosure } from "@mantine/hooks";
import { IconPlus, IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import {
  useChord,
  useChordMeta,
  useChordSearch,
  useDeleteShape,
  useFavorites,
  useRestoreChord,
  useSetHidden,
  useSetFavorite,
  type Chord,
  type ChordShape,
} from "../../api/chords";
import { useChordSpelling, useUpdateChordSpelling } from "../../api/settings";
import { EmptyState } from "../../components/EmptyState";
import { notifyError, notifySuccess } from "../../components/notify";
import { Page } from "../../components/Page";
import { displayChordName, displayNote, type Spelling } from "../../lib/chords/spelling";
import { QueryState } from "../../components/QueryState";
import { ChordShapeCard, type ViewMode } from "./ChordShapeCard";
import { ShapeEditorModal } from "./ShapeEditorModal";
import { CHORD_INSTRUMENTS, chordTuning, type ChordInstrument } from "../../lib/chords/instruments";
import { useStoredChoice } from "../../components/useStoredChoice";
import { usePlayChord } from "./usePlayChord";
import type { PlayMode } from "../../lib/audio/chordEvents";

const VIEW_MODE_KEY = "chords.viewMode";
const PLAY_MODE_KEY = "chords.playMode";
const INSTRUMENT_KEY = "chords.instrument";

const DEFAULT_ROOT = "C";
const DEFAULT_SUFFIX = "major";

// Atalhos de tipo; os demais ficam no Select com todos os sufixos.
const SHORTCUTS = [
  { suffix: "major", label: "maior" },
  { suffix: "minor", label: "menor" },
  { suffix: "7", label: "7" },
  { suffix: "m7", label: "m7" },
  { suffix: "maj7", label: "maj7" },
  { suffix: "sus2", label: "sus2" },
  { suffix: "sus4", label: "sus4" },
  { suffix: "dim", label: "dim" },
  { suffix: "aug", label: "aug" },
  { suffix: "add9", label: "add9" },
];

// A escolha fica na URL (?root=&suffix=): voltar/avançar funcionam e ela
// continua ao trocar de página.
export function ChordsPage() {
  const [params, setParams] = useSearchParams();
  const root = params.get("root") ?? DEFAULT_ROOT;
  const suffix = params.get("suffix") ?? DEFAULT_SUFFIX;
  const select = (next: { root: string; suffix: string }) => setParams(next);

  // Instrumento do dicionário (Etapa 22): violão ou ukulele.
  const [instrument, setInstrument] = useStoredChoice<ChordInstrument>(
    INSTRUMENT_KEY,
    "guitar",
    CHORD_INSTRUMENTS.map((i) => i.id),
  );
  const tuning = chordTuning(instrument);
  const meta = useChordMeta(instrument);
  const [showHidden, setShowHidden] = useState(false);
  const chord = useChord(root, suffix, showHidden, instrument);
  // Só exibição: os dados continuam com sustenido, e a busca aceita as duas grafias.
  const spellingQuery = useChordSpelling();
  const spelling: Spelling = spellingQuery.data?.spelling ?? "sharp";
  const updateSpelling = useUpdateChordSpelling();
  const show = (name: string) => displayChordName(name, spelling);
  const [mode, setMode] = useStoredChoice<ViewMode>(VIEW_MODE_KEY, "diagram", ["diagram", "combined"]);
  const [playMode, setPlayMode] = useStoredChoice<PlayMode>(PLAY_MODE_KEY, "strum", ["strum", "arpeggio"]);
  const { play, loading: playLoading } = usePlayChord();
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const favorites = useFavorites(favoritesOnly, instrument);

  const [editorOpen, editor] = useDisclosure(false);
  const [editing, setEditing] = useState<{ chord: Chord; shape: ChordShape } | null>(null);
  const setFavorite = useSetFavorite();
  const setHidden = useSetHidden();
  const restoreChord = useRestoreChord();
  const deleteShape = useDeleteShape();
  const [restoreTarget, setRestoreTarget] = useState<Chord | null>(null);

  const openNewShape = () => {
    setEditing(null);
    editor.open();
  };
  const openEdit = (chord: Chord) => (shape: ChordShape) => {
    setEditing({ chord, shape });
    editor.open();
  };
  const toggleFavorite = (shape: ChordShape) =>
    setFavorite.mutate({ id: shape.id, isFavorite: !shape.isFavorite }, { onError: notifyError });
  const [deleteTarget, setDeleteTarget] = useState<ChordShape | null>(null);

  const cardProps = (c: Chord) => ({
    chord: c,
    mode,
    spelling,
    tuning,
    onToggleFavorite: toggleFavorite,
    onEdit: openEdit(c),
    onDelete: setDeleteTarget,
    onPlay: (shape: ChordShape) => void play(shape.frets, playMode, tuning),
    onToggleHidden: (shape: ChordShape) =>
      setHidden.mutate(
        { id: shape.id, isHidden: !shape.isHidden },
        { onSuccess: () => notifySuccess(shape.isHidden ? "Forma visível de novo" : "Forma escondida"), onError: notifyError },
      ),
    onRestore: setRestoreTarget,
    playLoading,
  });

  return (
    <Page
      title="Acordes"
      actions={
        <Group gap="sm" wrap="nowrap">
          <ChordSearch spelling={spelling} instrument={instrument} onSelect={(c) => select({ root: c.root, suffix: c.suffix })} />
          <Button leftSection={<IconPlus size={16} />} onClick={openNewShape}>
            Novo shape
          </Button>
        </Group>
      }
      toolbar={
        <QueryState query={meta}>
          {(m) => (
            <Stack gap="sm">
              <Group gap="sm" wrap="nowrap">
                <ScrollArea type="never">
                  <SegmentedControl
                    aria-label="Tônica"
                    data={m.roots.map((r) => ({ value: r, label: displayNote(r, spelling) }))}
                    value={root}
                    onChange={(value) => select({ root: value, suffix })}
                  />
                </ScrollArea>
                <SegmentedControl
                  aria-label="Grafia"
                  data={[
                    { value: "sharp", label: "♯" },
                    { value: "flat", label: "♭" },
                  ]}
                  value={spelling}
                  onChange={(value) => updateSpelling.mutate(value as Spelling)}
                />
                <SegmentedControl
                  aria-label="Instrumento"
                  data={CHORD_INSTRUMENTS.map((i) => ({ value: i.id, label: i.name }))}
                  value={instrument}
                  onChange={(value) => setInstrument(value as ChordInstrument)}
                />
              </Group>
              <Group gap="xs" align="center">
                <Chip.Group multiple={false} value={suffix} onChange={(value) => select({ root, suffix: value })}>
                  {SHORTCUTS.map((s) => (
                    <Chip key={s.suffix} value={s.suffix} size="sm">
                      {s.label}
                    </Chip>
                  ))}
                </Chip.Group>
                <Select
                  aria-label="Tipo do acorde"
                  placeholder="Outros tipos"
                  searchable
                  w={150}
                  size="xs"
                  data={m.suffixes.map((s) => ({ value: s.suffix, label: show(s.label) }))}
                  value={suffix}
                  onChange={(value) => value && select({ root, suffix: value })}
                  allowDeselect={false}
                  nothingFoundMessage="Nenhum tipo encontrado"
                />
              </Group>
              <Group justify="space-between" align="flex-end" wrap="nowrap">
                <Title order={3} fz={36} lh={1.1}>
                  {favoritesOnly ? "Favoritos" : chord.data ? show(chord.data.name) : " "}
                </Title>
                <SegmentedControl
                  aria-label="Modo de tocar"
                  size="xs"
                  data={[
                    { value: "strum", label: "Batida" },
                    { value: "arpeggio", label: "Arpejo" },
                  ]}
                  value={playMode}
                  onChange={(value) => setPlayMode(value as PlayMode)}
                />
                <Switch
                  label="Mostrar escondidas"
                  checked={showHidden}
                  onChange={(e) => setShowHidden(e.currentTarget.checked)}
                />
                <Switch
                  label="Só favoritos"
                  checked={favoritesOnly}
                  onChange={(e) => setFavoritesOnly(e.currentTarget.checked)}
                />
                <SegmentedControl
                  aria-label="Modo de exibição"
                  size="xs"
                  data={[
                    { value: "diagram", label: "Diagrama" },
                    { value: "combined", label: "Diagrama + notas" },
                  ]}
                  value={mode}
                  onChange={(value) => setMode(value as ViewMode)}
                />
              </Group>
            </Stack>
          )}
        </QueryState>
      }
      scrollLabel="Diagramas do acorde"
    >
      {favoritesOnly ? (
        <QueryState query={favorites}>
          {(items) =>
            items.length > 0 ? (
              <SimpleGrid cols={{ base: 2, sm: 3, md: 4, lg: 5 }}>
                {items.flatMap((c) =>
                  (c.shapes ?? []).map((shape, i) => (
                    <ChordShapeCard key={shape.id} {...cardProps(c)} shape={shape} position={i + 1} showChordName />
                  )),
                )}
              </SimpleGrid>
            ) : (
              <EmptyState
                title="Nenhum favorito ainda"
                description="Use a estrela nos diagramas para guardar os que você mais usa."
              />
            )
          }
        </QueryState>
      ) : (
        <QueryState query={chord}>
          {(c) =>
            c && c.shapes && c.shapes.length > 0 ? (
              <SimpleGrid cols={{ base: 2, sm: 3, md: 4, lg: 5 }}>
                {c.shapes.map((shape, i) => (
                  <ChordShapeCard key={shape.id} {...cardProps(c)} shape={shape} position={i + 1} />
                ))}
              </SimpleGrid>
            ) : (
              <EmptyState title="Acorde não encontrado" description="Escolha outra tônica ou outro tipo." />
            )
          }
        </QueryState>
      )}

      <Modal opened={restoreTarget !== null} onClose={() => setRestoreTarget(null)} title="Voltar ao original">
        <Stack>
          <Text size="sm">
            As formas de {restoreTarget ? show(restoreTarget.name) : ""} voltam como vêm do dicionário. Suas alterações
            nesse acorde, inclusive as formas criadas e as escondidas, são perdidas.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setRestoreTarget(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={restoreChord.isPending}
              onClick={() => {
                if (!restoreTarget) return;
                restoreChord.mutate(restoreTarget.id, {
                  onSuccess: () => {
                    notifySuccess("Acorde de volta ao original");
                    setRestoreTarget(null);
                  },
                  onError: notifyError,
                });
              }}
            >
              Voltar ao original
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Excluir shape">
        <Stack>
          <Text size="sm">Excluir este shape? Essa ação não pode ser desfeita.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={deleteShape.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                deleteShape.mutate(deleteTarget.id, {
                  onSuccess: () => {
                    notifySuccess("Shape excluído");
                    setDeleteTarget(null);
                  },
                  onError: notifyError,
                });
              }}
            >
              Excluir
            </Button>
          </Group>
        </Stack>
      </Modal>

      <ShapeEditorModal
        opened={editorOpen}
        onClose={editor.close}
        spelling={spelling}
        playMode={playMode}
        editing={editing}
        onSaved={(saved) => {
          setFavoritesOnly(false);
          select({ root: saved.root, suffix: saved.suffix });
        }}
      />
    </Page>
  );
}

// Busca pelo nome, com equivalência enarmônica feita no backend ("Db7" → C#7).
function ChordSearch({
  spelling,
  instrument,
  onSelect,
}: {
  spelling: Spelling;
  instrument: ChordInstrument;
  onSelect: (chord: Chord) => void;
}) {
  const [text, setText] = useState("");
  const [debounced] = useDebouncedValue(text, 250);
  const results = useChordSearch(debounced, instrument);
  const items = results.data ?? [];

  return (
    <Autocomplete
      aria-label="Buscar acorde"
      placeholder="Buscar acorde (ex.: C#m7)"
      leftSection={<IconSearch size={16} />}
      w={240}
      value={text}
      onChange={setText}
      data={items.map((c) => displayChordName(c.name, spelling))}
      // O backend já filtrou (com enarmonia); o filtro do Mantine esconderia "C#7" ao digitar "Db7".
      filter={({ options }) => options}
      onOptionSubmit={(name) => {
        const found = items.find((c) => displayChordName(c.name, spelling) === name);
        if (found) {
          onSelect(found);
          setText("");
        }
      }}
    />
  );
}
