import { ActionIcon, Button, Group, Modal, NumberInput, Select, Stack, Text } from "@mantine/core";
import { IconPlayerPlay } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import {
  useChordMeta,
  useCreateShape,
  useUpdateShape,
  type Chord,
  type ChordMeta,
  type ChordShape,
} from "../../api/chords";
import { ApiError } from "../../api/client";
import { notifyError, notifySuccess } from "../../components/notify";
import { analyzeShape } from "../../lib/chords/analyze";
import { detectChord } from "../../lib/chords/detect";
import { diagramWindow } from "../../lib/chords/diagram";
import { displayChordName, displayNote, type Spelling } from "../../lib/chords/spelling";
import type { PlayMode } from "../../lib/audio/chordEvents";
import { log } from "../../log";
import { ChordDiagram } from "./ChordDiagram";
import { usePlayChord } from "./usePlayChord";

type ShapeEditorModalProps = {
  opened: boolean;
  onClose: () => void;
  spelling: Spelling;
  playMode: PlayMode;
  // Edição: o acorde e o shape que estão sendo alterados.
  editing?: { chord: Chord; shape: ChordShape } | null;
  onSaved: (chord: Chord) => void;
};

const EMPTY_FRETS = [0, 0, 0, 0, 0, 0];
const NO_FINGERS = [0, 0, 0, 0, 0, 0];
const FINGER_OPTIONS = [
  { value: "0", label: "–" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
];

export function ShapeEditorModal({ opened, onClose, spelling, playMode, editing = null, onSaved }: ShapeEditorModalProps) {
  const meta = useChordMeta();

  return (
    <Modal opened={opened} onClose={onClose} title={editing ? "Editar shape" : "Novo shape"} size="lg">
      {meta.data && opened && (
        <ShapeEditorForm
          key={editing?.shape.id ?? "novo"}
          meta={meta.data}
          spelling={spelling}
          playMode={playMode}
          editing={editing}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  );
}

function ShapeEditorForm({
  meta,
  spelling,
  playMode,
  editing,
  onClose,
  onSaved,
}: {
  meta: ChordMeta;
  spelling: Spelling;
  playMode: PlayMode;
  editing: { chord: Chord; shape: ChordShape } | null;
  onClose: () => void;
  onSaved: (chord: Chord) => void;
}) {
  const [frets, setFrets] = useState<number[]>(editing?.shape.frets ?? EMPTY_FRETS);
  const [fingers, setFingers] = useState<number[]>(editing?.shape.fingers ?? NO_FINGERS);
  const [barres, setBarres] = useState<number[]>(editing?.shape.barres ?? []);
  const [start, setStart] = useState<number>(editing ? diagramWindow(editing.shape.frets).start : 1);
  const [root, setRoot] = useState(editing?.chord.root ?? "C");
  const [suffix, setSuffix] = useState(editing?.chord.suffix ?? "major");
  // Enquanto o usuário não escolhe à mão, o nome segue a sugestão.
  const [nameChosen, setNameChosen] = useState(editing !== null);

  const allowedSuffixes = meta.suffixes.map((s) => s.suffix);
  const candidates = detectChord(frets, allowedSuffixes);

  useEffect(() => {
    if (!nameChosen && candidates.length > 0) {
      setRoot(candidates[0].root);
      setSuffix(candidates[0].suffix);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates[0]?.name, nameChosen]);

  const createShape = useCreateShape();
  const updateShape = useUpdateShape();
  const saving = createShape.isPending || updateShape.isPending;

  const analysis = analyzeShape(frets, root, suffix, spelling);
  const { play, loading: playLoading } = usePlayChord();
  const barreOptions = [...new Set(frets.filter((f) => f > 0))].sort((a, b) => a - b);

  // Clique numa casa: liga, ou desliga se a corda já estava ali.
  function toggleCell(stringIndex: number, fret: number) {
    setFrets((prev) => prev.map((f, i) => (i === stringIndex ? (f === fret ? 0 : fret) : f)));
  }

  // Clique no topo: alterna solta e abafada.
  function toggleTop(stringIndex: number) {
    setFrets((prev) => prev.map((f, i) => (i === stringIndex ? (f === -1 ? 0 : -1) : f)));
  }

  function save() {
    const input = { root, suffix, frets, fingers, barres: barres.filter((b) => frets.includes(b)) };
    const done = (chord: Chord) => {
      log.info(editing ? "chord_shape.updated" : "chord_shape.created", { root, suffix, frets: frets.join(",") });
      notifySuccess(editing ? "Shape atualizado" : "Shape salvo");
      onSaved(chord);
      onClose();
    };
    const onError = (error: unknown) => {
      if (error instanceof ApiError && error.fields) {
        notifyError(new ApiError(error.status, error.code, Object.values(error.fields)[0] ?? error.message));
        return;
      }
      notifyError(error);
    };

    if (editing) {
      updateShape.mutate({ id: editing.shape.id, input }, { onSuccess: done, onError });
    } else {
      createShape.mutate(input, { onSuccess: done, onError });
    }
  }

  return (
    <Stack>
      <Group align="flex-start" wrap="nowrap" gap="xl">
        <Stack align="center" gap="xs">
          <ChordDiagram
            frets={frets}
            fingers={fingers}
            barres={barres}
            size="lg"
            showFingers
            editable
            start={start}
            onCellClick={toggleCell}
            onTopClick={toggleTop}
            title="Shape em edição"
            bottomRows={[analysis.strings.map((s) => s?.note ?? ""), analysis.strings.map((s) => s?.interval ?? "")]}
            highlightRoot={analysis.strings.map((s) => s?.interval === "1")}
          />
          <Group gap="xs">
            <ActionIcon
              variant="light"
              aria-label="Tocar shape"
              loading={playLoading}
              onClick={() => void play(frets, playMode)}
            >
              <IconPlayerPlay size={16} />
            </ActionIcon>
            <Text size="sm">Notas: {analysis.chordNotes.join(" · ") || "—"}</Text>
          </Group>
        </Stack>

        <Stack gap="sm" style={{ flex: 1 }}>
          <Text size="sm" c={candidates.length > 0 ? undefined : "dimmed"}>
            {candidates.length > 0 ? (
              <>
                Parece: <strong>{displayChordName(candidates[0].name, spelling)}</strong>
                {candidates.length > 1 &&
                  ` (ou ${candidates
                    .slice(1, 4)
                    .map((c) => displayChordName(c.name, spelling))
                    .join(", ")})`}
              </>
            ) : (
              "Nenhum acorde conhecido com essas notas — escolha a tônica e o tipo."
            )}
          </Text>

          <Group grow>
            <Select
              label="Tônica"
              data={meta.roots.map((r) => ({ value: r, label: displayNote(r, spelling) }))}
              value={root}
              onChange={(value) => {
                if (value) {
                  setRoot(value);
                  setNameChosen(true);
                }
              }}
              allowDeselect={false}
            />
            <Select
              label="Tipo"
              searchable
              data={meta.suffixes.map((s) => ({ value: s.suffix, label: displayChordName(s.label, spelling) }))}
              value={suffix}
              onChange={(value) => {
                if (value) {
                  setSuffix(value);
                  setNameChosen(true);
                }
              }}
              allowDeselect={false}
              nothingFoundMessage="Nenhum tipo encontrado"
            />
          </Group>

          <Group grow>
            <NumberInput
              label="Casa inicial"
              min={1}
              max={20}
              allowDecimal={false}
              allowNegative={false}
              clampBehavior="strict"
              value={start}
              onChange={(value) => typeof value === "number" && setStart(value)}
            />
            <Select
              label="Pestana"
              data={[{ value: "", label: "Nenhuma" }, ...barreOptions.map((f) => ({ value: String(f), label: `Casa ${f}` }))]}
              value={barres[0] !== undefined ? String(barres[0]) : ""}
              onChange={(value) => setBarres(value ? [Number(value)] : [])}
              allowDeselect={false}
            />
          </Group>

          <div>
            <Text size="sm" fw={500} mb={4}>
              Dedos
            </Text>
            <Group gap={6} wrap="nowrap">
              {fingers.map((finger, i) => (
                <Select
                  key={i}
                  aria-label={`Dedo na ${6 - i}ª corda`}
                  size="xs"
                  w={60}
                  data={FINGER_OPTIONS}
                  value={String(finger)}
                  onChange={(value) =>
                    setFingers((prev) => prev.map((f, index) => (index === i ? Number(value ?? 0) : f)))
                  }
                  allowDeselect={false}
                />
              ))}
            </Group>
          </div>
        </Stack>
      </Group>

      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          Cancelar
        </Button>
        <Button onClick={save} loading={saving}>
          Salvar
        </Button>
      </Group>
    </Stack>
  );
}
