import { MAX_FRET, emptyColumn, type Column, type Stave, type TabDocument } from "./model";
import { staveContentWidth } from "./render";

export type Cursor = { stave: number; column: number; string: number }; // column pode ser == columns.length (fim)

export type LastDigit = { at: number; stave: number; column: number; string: number };

// Intervalo de colunas selecionado dentro de um stave (todas as cordas).
export type Selection = { stave: number; from: number; to: number };

export type EditorState = {
  doc: TabDocument;
  cursor: Cursor;
  lastDigit: LastDigit | null;
  selection: Selection | null;
};

export type EditorAction =
  | { type: "move"; dir: "left" | "right" | "up" | "down" }
  | { type: "digit"; digit: string; now: number }
  | { type: "technique"; token: string }
  | { type: "space" }
  | { type: "backspace" }
  | { type: "deleteColumn" }
  | { type: "splitStave" }
  | { type: "setCursor"; cursor: Cursor }
  | { type: "extendSelection"; dir: "left" | "right" }
  | { type: "selectTo"; cursor: Cursor }
  | { type: "clearSelection" }
  | { type: "copy" }
  | { type: "cut" }
  | { type: "paste" }
  | { type: "duplicate" }
  | { type: "insertColumn" }
  | { type: "addStave" }
  | { type: "appendStaves"; staves: Stave[] }
  | { type: "deleteStave"; stave: number }
  // Troca o documento inteiro (mudar de instrumento redesenha as cordas).
  | { type: "replaceDoc"; doc: TabDocument };

// Dois dígitos viram um número só (1 e 2 = 12) se vierem rápido, na mesma célula.
export const DIGIT_JOIN_MS = 800;

export function initialState(doc: TabDocument): EditorState {
  const stave = Math.max(0, doc.staves.length - 1);
  return {
    doc,
    cursor: { stave, column: doc.staves[stave]?.columns.length ?? 0, string: 0 },
    lastDigit: null,
    selection: null,
  };
}

// Área de transferência interna (só desta janela).
let clipboard: Column[] = [];

export function clipboardColumns(): Column[] {
  return clipboard;
}

export function setClipboard(columns: Column[]): void {
  clipboard = columns.map((col) => [...col]);
}

// Colunas do intervalo selecionado (ou a coluna do cursor, sem seleção).
export function selectedColumns(state: EditorState): Column[] {
  const range = selectionRange(state);
  if (!range) return [];
  return state.doc.staves[range.stave].columns.slice(range.from, range.to + 1).map((col) => [...col]);
}

function selectionRange(state: EditorState): Selection | null {
  if (state.selection) {
    const { stave, from, to } = state.selection;
    return { stave, from: Math.min(from, to), to: Math.max(from, to) };
  }
  const stave = state.doc.staves[state.cursor.stave];
  if (!stave || state.cursor.column >= stave.columns.length) return null;
  return { stave: state.cursor.stave, from: state.cursor.column, to: state.cursor.column };
}

const withStaves = (doc: TabDocument, staves: Stave[]): TabDocument => ({ ...doc, staves });

function replaceStave(doc: TabDocument, index: number, columns: Column[]): TabDocument {
  return withStaves(
    doc,
    doc.staves.map((stave, i) => (i === index ? { ...stave, columns } : stave)),
  );
}

export function reduce(state: EditorState, action: EditorAction, tuning: string[]): EditorState {
  if (action.type === "replaceDoc") {
    return {
      ...state,
      doc: action.doc,
      cursor: { stave: 0, column: 0, string: 0 },
      selection: null,
      lastDigit: null,
    };
  }

  const { doc, cursor } = state;
  const stave = doc.staves[cursor.stave];
  if (!stave) return state;

  switch (action.type) {
    case "setCursor":
      return { ...state, cursor: action.cursor, lastDigit: null, selection: null };

    case "clearSelection":
      return state.selection ? { ...state, selection: null } : state;

    case "extendSelection": {
      const current = state.selection ?? { stave: cursor.stave, from: cursor.column, to: cursor.column };
      const limit = doc.staves[current.stave].columns.length - 1;
      const to = action.dir === "left" ? Math.max(0, current.to - 1) : Math.min(limit, current.to + 1);
      return { ...state, selection: { ...current, to }, cursor: { ...cursor, column: to }, lastDigit: null };
    }

    case "selectTo": {
      if (action.cursor.stave !== cursor.stave) {
        return { ...state, cursor: action.cursor, selection: null };
      }
      const from = state.selection?.from ?? cursor.column;
      return { ...state, selection: { stave: cursor.stave, from, to: action.cursor.column }, cursor: action.cursor };
    }

    case "copy": {
      const columns = selectedColumns(state);
      if (columns.length > 0) setClipboard(columns);
      return state;
    }

    case "cut": {
      const range = selectionRange(state);
      const columns = selectedColumns(state);
      if (!range || columns.length === 0) return state;
      setClipboard(columns);
      const remaining = doc.staves[range.stave].columns.filter((_, i) => i < range.from || i > range.to);
      return {
        ...state,
        doc: replaceStave(doc, range.stave, remaining),
        cursor: { ...cursor, stave: range.stave, column: Math.min(range.from, remaining.length) },
        selection: null,
        lastDigit: null,
      };
    }

    case "paste": {
      if (clipboard.length === 0) return state;
      const columns = [...stave.columns];
      const at = Math.min(cursor.column, columns.length);
      columns.splice(at, 0, ...clipboard.map((col) => [...col]));
      return {
        ...state,
        doc: replaceStave(doc, cursor.stave, columns),
        cursor: { ...cursor, column: at + clipboard.length },
        selection: null,
        lastDigit: null,
      };
    }

    case "duplicate": {
      const range = selectionRange(state);
      const columns = selectedColumns(state);
      if (!range || columns.length === 0) return state;
      const next = [...doc.staves[range.stave].columns];
      next.splice(range.to + 1, 0, ...columns);
      return {
        ...state,
        doc: replaceStave(doc, range.stave, next),
        selection: { stave: range.stave, from: range.to + 1, to: range.to + columns.length },
        cursor: { ...cursor, column: range.to + columns.length },
        lastDigit: null,
      };
    }

    case "insertColumn": {
      const columns = [...stave.columns];
      columns.splice(Math.min(cursor.column, columns.length), 0, emptyColumn(tuning.length));
      return { ...state, doc: replaceStave(doc, cursor.stave, columns), selection: null, lastDigit: null };
    }

    case "appendStaves": {
      if (action.staves.length === 0) return state;
      // Um stave vazio no fim do documento não precisa sobrar.
      const existing = doc.staves.filter((s, i) => i < doc.staves.length - 1 || s.columns.length > 0);
      const staves = [...existing, ...action.staves];
      return {
        ...state,
        doc: withStaves(doc, staves),
        cursor: { stave: staves.length - 1, column: staves[staves.length - 1].columns.length, string: cursor.string },
        selection: null,
        lastDigit: null,
      };
    }

    case "addStave": {
      const staves = [...doc.staves, { columns: [] }];
      return {
        ...state,
        doc: withStaves(doc, staves),
        cursor: { stave: staves.length - 1, column: 0, string: cursor.string },
        selection: null,
        lastDigit: null,
      };
    }

    case "deleteStave": {
      if (doc.staves.length <= 1) {
        return { ...state, doc: replaceStave(doc, action.stave, []), cursor: { stave: 0, column: 0, string: cursor.string }, selection: null };
      }
      const staves = doc.staves.filter((_, i) => i !== action.stave);
      const staveIndex = Math.min(cursor.stave, staves.length - 1);
      return {
        ...state,
        doc: withStaves(doc, staves),
        cursor: { stave: staveIndex, column: 0, string: cursor.string },
        selection: null,
        lastDigit: null,
      };
    }

    case "move":
      return { ...state, cursor: move(doc, cursor, action.dir, tuning.length), lastDigit: null };

    case "digit":
      return typeDigit(state, action.digit, action.now, tuning);

    case "technique":
      return applyTechnique(state, action.token, tuning.length);

    case "space": {
      if (cursor.column >= stave.columns.length) {
        return append(state, emptyColumn(tuning.length), tuning);
      }
      return { ...state, cursor: { ...cursor, column: cursor.column + 1 }, lastDigit: null };
    }

    case "backspace": {
      const column = stave.columns[cursor.column];
      if (column && column[cursor.string] !== "") {
        const columns = stave.columns.map((col, i) =>
          i === cursor.column ? col.map((token, s) => (s === cursor.string ? "" : token)) : col,
        );
        return { ...state, doc: replaceStave(doc, cursor.stave, columns), lastDigit: null };
      }
      return { ...state, cursor: move(doc, cursor, "left", tuning.length), lastDigit: null };
    }

    case "deleteColumn": {
      if (cursor.column >= stave.columns.length) return state;
      const columns = stave.columns.filter((_, i) => i !== cursor.column);
      return {
        ...state,
        doc: replaceStave(doc, cursor.stave, columns),
        cursor: { ...cursor, column: Math.min(cursor.column, columns.length) },
        lastDigit: null,
      };
    }

    case "splitStave": {
      const staves = [...doc.staves];
      staves.splice(
        cursor.stave,
        1,
        { ...stave, columns: stave.columns.slice(0, cursor.column) },
        { columns: stave.columns.slice(cursor.column) },
      );
      return {
        ...state,
        doc: withStaves(doc, staves),
        cursor: { stave: cursor.stave + 1, column: 0, string: cursor.string },
        lastDigit: null,
      };
    }
  }
}

function move(doc: TabDocument, cursor: Cursor, dir: "left" | "right" | "up" | "down", strings: number): Cursor {
  const stave = doc.staves[cursor.stave];
  switch (dir) {
    case "up":
      return { ...cursor, string: Math.min(strings - 1, cursor.string + 1) };
    case "down":
      return { ...cursor, string: Math.max(0, cursor.string - 1) };
    case "left": {
      if (cursor.column > 0) return { ...cursor, column: cursor.column - 1 };
      if (cursor.stave === 0) return cursor;
      const previous = doc.staves[cursor.stave - 1];
      return { ...cursor, stave: cursor.stave - 1, column: previous.columns.length };
    }
    case "right": {
      if (cursor.column < stave.columns.length) return { ...cursor, column: cursor.column + 1 };
      if (cursor.stave + 1 >= doc.staves.length) return cursor;
      return { ...cursor, stave: cursor.stave + 1, column: 0 };
    }
  }
}

// Acrescenta uma coluna no fim do stave; se a linha passar da largura, a
// coluna vai para um stave novo logo abaixo (com o cursor junto).
function append(state: EditorState, column: Column, tuning: string[]): EditorState {
  const { doc, cursor } = state;
  const stave = doc.staves[cursor.stave];
  const grown: Stave = { ...stave, columns: [...stave.columns, column] };

  if (stave.columns.length > 0 && staveContentWidth(grown) > doc.staveWidth) {
    const staves = [...doc.staves];
    staves.splice(cursor.stave + 1, 0, { columns: [column] });
    return {
      ...state,
      doc: withStaves(doc, staves),
      cursor: { stave: cursor.stave + 1, column: 1, string: cursor.string },
      lastDigit: null,
    };
  }

  return {
    ...state,
    doc: replaceStave(doc, cursor.stave, grown.columns),
    cursor: { ...cursor, column: grown.columns.length },
    lastDigit: null,
  };
}

function typeDigit(state: EditorState, digit: string, now: number, tuning: string[]): EditorState {
  let next = state;
  // No fim do stave, o dígito cria a coluna.
  if (state.cursor.column >= state.doc.staves[state.cursor.stave].columns.length) {
    next = append(state, emptyColumn(tuning.length), tuning);
    next = { ...next, cursor: { ...next.cursor, column: next.cursor.column - 1 } };
  }

  const { doc, cursor } = next;
  const stave = doc.staves[cursor.stave];
  const current = stave.columns[cursor.column][cursor.string];
  const last = state.lastDigit;
  const sameCell =
    last !== null &&
    last.stave === cursor.stave &&
    last.column === cursor.column &&
    last.string === cursor.string &&
    now - last.at < DIGIT_JOIN_MS;

  const joined = current + digit;
  const token = sameCell && current.length === 1 && Number(joined) <= MAX_FRET ? joined : digit;

  const columns = stave.columns.map((col, i) =>
    i === cursor.column ? col.map((value, s) => (s === cursor.string ? token : value)) : col,
  );

  return {
    ...next,
    doc: replaceStave(doc, cursor.stave, columns),
    cursor,
    lastDigit: { at: now, stave: cursor.stave, column: cursor.column, string: cursor.string },
  };
}

// A técnica entra numa coluna própria depois da nota atual; o cursor para na
// coluna seguinte, pronta para a próxima nota.
function applyTechnique(state: EditorState, token: string, strings: number): EditorState {
  const { doc, cursor } = state;
  const stave = doc.staves[cursor.stave];

  const techniqueColumn = emptyColumn(strings);
  techniqueColumn[cursor.string] = token;

  const columns = [...stave.columns];
  const at = Math.min(cursor.column + 1, columns.length);
  columns.splice(at, 0, techniqueColumn);

  const next = at + 1;
  if (next !== columns.length) {
    columns.splice(next, 0, emptyColumn(strings));
  }

  return {
    ...state,
    doc: replaceStave(doc, cursor.stave, columns),
    cursor: { ...cursor, column: next },
    selection: null,
    lastDigit: null,
  };
}
