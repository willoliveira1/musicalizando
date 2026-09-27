import { DIGIT_JOIN_MS, initialState, reduce, type Cursor, type EditorAction, type EditorState } from "./editor";
import type { TabDocument } from "./model";

export type History = { past: TabDocument[]; present: EditorState; future: TabDocument[] };

export type HistoryAction = EditorAction | { type: "undo" } | { type: "redo" };

export const HISTORY_LIMIT = 100;

export function initialHistory(doc: TabDocument): History {
  return { past: [], present: initialState(doc), future: [] };
}

// O cursor precisa continuar apontando para um lugar que existe depois de
// desfazer (o documento pode ter menos colunas).
function clampCursor(doc: TabDocument, cursor: Cursor, strings: number): Cursor {
  const stave = Math.max(0, Math.min(cursor.stave, doc.staves.length - 1));
  const columns = doc.staves[stave]?.columns.length ?? 0;
  return {
    stave,
    column: Math.min(cursor.column, columns),
    string: Math.min(strings - 1, Math.max(0, cursor.string)),
  };
}

// Dígitos seguidos na mesma célula (1 → 12) contam como um passo só.
function continuesDigit(state: EditorState, action: HistoryAction): boolean {
  if (action.type !== "digit" || state.lastDigit === null) return false;
  const { stave, column, string } = state.cursor;
  const last = state.lastDigit;
  return (
    last.stave === stave && last.column === column && last.string === string && action.now - last.at < DIGIT_JOIN_MS
  );
}

export function historyReduce(history: History, action: HistoryAction, tuning: string[]): History {
  const { past, present, future } = history;

  if (action.type === "undo") {
    if (past.length === 0) return history;
    const doc = past[past.length - 1];
    return {
      past: past.slice(0, -1),
      present: { ...present, doc, cursor: clampCursor(doc, present.cursor, tuning.length), selection: null, lastDigit: null },
      future: [present.doc, ...future],
    };
  }

  if (action.type === "redo") {
    if (future.length === 0) return history;
    const [doc, ...rest] = future;
    return {
      past: [...past, present.doc],
      present: { ...present, doc, cursor: clampCursor(doc, present.cursor, tuning.length), selection: null, lastDigit: null },
      future: rest,
    };
  }

  const next = reduce(present, action, tuning);
  if (next === present) return history;

  const changed = next.doc !== present.doc;
  if (!changed || continuesDigit(present, action)) {
    return { past, present: next, future: changed ? [] : future };
  }

  return { past: [...past, present.doc].slice(-HISTORY_LIMIT), present: next, future: [] };
}
