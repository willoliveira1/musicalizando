import { Box, Stack, Text } from "@mantine/core";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { TECHNIQUES, type TabDocument } from "../../lib/tab/model";
import type { Cursor, EditorAction } from "../../lib/tab/editor";
import { layoutStave, type Segment } from "../../lib/tab/render";

type TabEditorProps = {
  doc: TabDocument;
  cursor: Cursor;
  tuning: string[];
  onAction: (action: EditorAction) => void;
};

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const CURSOR_BG = "var(--mantine-color-blue-light)";

// Teclas que o editor trata; as demais passam direto.
function toAction(event: KeyboardEvent<HTMLDivElement>): EditorAction | null {
  const key = event.key;
  if (event.ctrlKey || event.altKey || event.metaKey) return null;

  switch (key) {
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

export function TabEditor({ doc, cursor, tuning, onAction }: TabEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  useEffect(() => {
    cursorRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cursor]);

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
            <Text size="sm" c="dimmed" mb={4} style={{ fontFamily: "inherit" }}>
              Stave {staveIndex + 1}:
            </Text>
            {layoutStave(stave, tuning, doc.staveWidth).lines.map((line) => (
              <div key={line.stringIndex}>
                <span>{line.label}|</span>
                {line.segments.map((segment, i) => {
                  const current = isCursor(staveIndex, line.stringIndex, segment, stave.columns.length);
                  const clickable = segment.kind === "cell";
                  return (
                    <span
                      key={i}
                      ref={current ? cursorRef : undefined}
                      data-cursor={current || undefined}
                      data-column={segment.column}
                      data-string={line.stringIndex}
                      onClick={
                        clickable
                          ? () =>
                              onAction({
                                type: "setCursor",
                                cursor: { stave: staveIndex, column: segment.column ?? 0, string: line.stringIndex },
                              })
                          : undefined
                      }
                      style={{
                        background: current ? CURSOR_BG : undefined,
                        borderRadius: current ? 2 : undefined,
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
      </Stack>
    </Box>
  );
}
