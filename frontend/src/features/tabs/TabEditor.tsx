import { ActionIcon, Box, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { Cursor, Selection } from "../../lib/tab/editor";
import type { HistoryAction } from "../../lib/tab/history";
import { TECHNIQUES, type TabDocument } from "../../lib/tab/model";
import { layoutStave, type Segment } from "../../lib/tab/render";

type TabEditorProps = {
  doc: TabDocument;
  cursor: Cursor;
  selection: Selection | null;
  tuning: string[];
  onAction: (action: HistoryAction) => void;
};

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const CURSOR_BG = "var(--mantine-color-blue-light)";
const SELECTION_BG = "var(--mantine-color-blue-light-hover)";

// Teclas que o editor trata; as demais passam direto.
function toAction(event: KeyboardEvent<HTMLDivElement>): HistoryAction | null {
  const key = event.key;
  const lower = key.toLowerCase();

  if (event.ctrlKey || event.metaKey) {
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

export function TabEditor({ doc, cursor, selection, tuning, onAction }: TabEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  useEffect(() => {
    cursorRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cursor]);

  const isSelected = (staveIndex: number, segment: Segment) => {
    if (!selection || selection.stave !== staveIndex || segment.kind !== "cell" || segment.column === undefined) {
      return false;
    }
    const from = Math.min(selection.from, selection.to);
    const to = Math.max(selection.from, selection.to);
    return segment.column >= from && segment.column <= to;
  };

  const isCursor = (staveIndex: number, stringIndex: number, segment: Segment, columns: number) =>
    staveIndex === cursor.stave &&
    stringIndex === cursor.string &&
    ((segment.kind === "cell" && segment.column === cursor.column) ||
      (segment.kind === "end" && cursor.column >= columns));

  return (
    <Box
      ref={ref}
      tabIndex={0}
      aria-label="Editor de tablatura"
      onKeyDown={(event) => {
        const action = toAction(event);
        if (!action) return;
        event.preventDefault();
        onAction(action);
      }}
      style={{ fontFamily: MONO, fontSize: 16, lineHeight: 1.5, outline: "none", whiteSpace: "pre" }}
    >
      <Stack gap="lg">
        {doc.staves.map((stave, staveIndex) => (
          <div key={staveIndex}>
            <Group gap={4} mb={4}>
              <Text size="sm" c="dimmed" style={{ fontFamily: "inherit" }}>
                Stave {staveIndex + 1}:
              </Text>
              <Tooltip label="Excluir stave">
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label={"Excluir stave " + (staveIndex + 1)}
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
                  const clickable = segment.kind === "cell";
                  return (
                    <span
                      key={i}
                      ref={current ? cursorRef : undefined}
                      data-cursor={current || undefined}
                      data-selected={selected || undefined}
                      data-column={clickable ? segment.column : undefined}
                      data-string={line.stringIndex}
                      onClick={
                        clickable
                          ? (event) =>
                              onAction({
                                type: event.shiftKey ? "selectTo" : "setCursor",
                                cursor: { stave: staveIndex, column: segment.column ?? 0, string: line.stringIndex },
                              })
                          : undefined
                      }
                      style={{
                        background: current ? CURSOR_BG : selected ? SELECTION_BG : undefined,
                        borderRadius: current || selected ? 2 : undefined,
                        cursor: clickable ? "pointer" : undefined,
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
            Stave
          </Button>
        </Group>
      </Stack>
    </Box>
  );
}
