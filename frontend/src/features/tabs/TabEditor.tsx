import { ActionIcon, Box, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { Cursor, Selection } from "../../lib/tab/editor";
import type { HistoryAction } from "../../lib/tab/history";
import { TECHNIQUES, type TabDocument } from "../../lib/tab/model";
import { cursorForSegment } from "../../lib/tab/click";
import { layoutStave, type Segment } from "../../lib/tab/render";

type TabEditorProps = {
  doc: TabDocument;
  cursor: Cursor;
  selection: Selection | null;
  playingStep: { stave: number; column: number } | null;
  tuning: string[];
  onAction: (action: HistoryAction) => void;
  onTogglePlay: () => void;
};

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
// Azul cheio: o realce claro sumia no fundo escuro (Etapa 23).
const CURSOR_BG = "var(--mantine-color-blue-6)";
const CURSOR_FG = "var(--mantine-color-white)";
const SELECTION_BG = "var(--mantine-color-blue-light-hover)";
const PLAYING_BG = "var(--mantine-color-green-light)";

// Teclas que o editor trata; as demais passam direto.
type EditorKeyAction = HistoryAction | { type: "togglePlay" };

function toAction(event: KeyboardEvent<HTMLDivElement>): EditorKeyAction | null {
  const key = event.key;
  const lower = key.toLowerCase();

  if (event.ctrlKey || event.metaKey) {
    if (key === "Enter") return { type: "togglePlay" };
    if (lower === "z") return event.shiftKey ? { type: "redo" } : { type: "undo" };
    if (lower === "y") return { type: "redo" };
    if (lower === "c") return { type: "copy" };
    if (lower === "x") return { type: "cut" };
    if (lower === "v") return { type: "paste" };
    if (lower === "d") return { type: "duplicate" };
    return null;
  }
  if (event.altKey) return null;

  if (event.shiftKey && (key === "ArrowLeft" || key === "ArrowRight")) {
    return { type: "extendSelection", dir: key === "ArrowLeft" ? "left" : "right" };
  }

  switch (key) {
    case "Escape":
      return { type: "clearSelection" };
    case "Insert":
      return { type: "insertColumn" };
    case "ArrowLeft":
      return { type: "move", dir: "left" };
    case "ArrowRight":
      return { type: "move", dir: "right" };
    case "ArrowUp":
      return { type: "move", dir: "up" };
    case "ArrowDown":
      return { type: "move", dir: "down" };
    case " ":
      return { type: "space" };
    case "Backspace":
      return { type: "backspace" };
    case "Delete":
      return { type: "deleteColumn" };
    case "Enter":
      return { type: "splitStave" };
  }

  if (/^[0-9]$/.test(key)) {
    return { type: "digit", digit: key, now: Date.now() };
  }
  if (key in TECHNIQUES) {
    return { type: "technique", token: key };
  }
  return null;
}

export function TabEditor({ doc, cursor, selection, playingStep, tuning, onAction, onTogglePlay }: TabEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const playingRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  useEffect(() => {
    cursorRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cursor]);

  useEffect(() => {
    playingRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [playingStep]);

  const isSelected = (staveIndex: number, segment: Segment) => {
    if (!selection || selection.stave !== staveIndex || segment.kind !== "cell" || segment.column === undefined) {
      return false;
    }
    const from = Math.min(selection.from, selection.to);
    const to = Math.max(selection.from, selection.to);
    return segment.column >= from && segment.column <= to;
  };

  const isPlaying = (staveIndex: number, segment: Segment) =>
    playingStep !== null &&
    playingStep.stave === staveIndex &&
    segment.kind === "cell" &&
    segment.column === playingStep.column;

  const isCursor = (staveIndex: number, stringIndex: number, segment: Segment, columns: number) =>
    staveIndex === cursor.stave &&
    stringIndex === cursor.string &&
    ((segment.kind === "cell" && segment.column === cursor.column) ||
      (segment.kind === "end" && segment.first === true && cursor.column >= columns));

  return (
    <Box
      ref={ref}
      tabIndex={0}
      aria-label="Editor de tablatura"
      onKeyDown={(event) => {
        const action = toAction(event);
        if (!action) return;
        event.preventDefault();
        if (action.type === "togglePlay") {
          onTogglePlay();
          return;
        }
        onAction(action);
      }}
      style={{ fontFamily: MONO, fontSize: 16, lineHeight: 1.5, outline: "none", whiteSpace: "pre" }}
    >
      <Stack gap="lg">
        {doc.staves.map((stave, staveIndex) => (
          <div key={staveIndex}>
            <Group gap={4} mb={4}>
              <Text size="sm" c="dimmed" style={{ fontFamily: "inherit" }}>
                Pauta {staveIndex + 1}:
              </Text>
              <Tooltip label="Excluir pauta">
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label={"Excluir pauta " + (staveIndex + 1)}
                  onClick={() => onAction({ type: "deleteStave", stave: staveIndex })}
                >
                  <IconTrash size={14} />
                </ActionIcon>
              </Tooltip>
            </Group>
            {layoutStave(stave, tuning, doc.staveWidth).lines.map((line) => (
              <div key={line.stringIndex}>
                <span>{line.label}|</span>
                {line.segments.map((segment, i) => {
                  const current = isCursor(staveIndex, line.stringIndex, segment, stave.columns.length);
                  const selected = isSelected(staveIndex, segment);
                  const playing = isPlaying(staveIndex, segment);
                  // Qualquer pedaço da linha leva o cursor a algum lugar: a
                  // casa e o separador, à coluna deles; o vazio, ao fim da
                  // pauta (Etapa 23).
                  const alvo = { stave: staveIndex, string: line.stringIndex, columns: stave.columns.length };
                  return (
                    <span
                      key={i}
                      ref={playing && line.stringIndex === 0 ? playingRef : current ? cursorRef : undefined}
                      data-cursor={current || undefined}
                      data-selected={selected || undefined}
                      data-playing={playing || undefined}
                      data-kind={segment.kind}
                      data-column={segment.column}
                      data-string={line.stringIndex}
                      onClick={(event) =>
                        onAction({
                          type: event.shiftKey ? "selectTo" : "setCursor",
                          cursor: cursorForSegment(segment, alvo),
                        })
                      }
                      style={{
                        background: playing ? PLAYING_BG : current ? CURSOR_BG : selected ? SELECTION_BG : undefined,
                        color: current && !playing ? CURSOR_FG : undefined,
                        borderRadius: current || selected || playing ? 2 : undefined,
                        cursor: "pointer",
                      }}
                    >
                      {segment.text}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        ))}

        <Group>
          <Button
            variant="default"
            size="compact-sm"
            leftSection={<IconPlus size={14} />}
            onClick={() => onAction({ type: "addStave" })}
          >
            Pauta
          </Button>
        </Group>
      </Stack>
    </Box>
  );
}
