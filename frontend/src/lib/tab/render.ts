import { CONNECTING, STRING_COUNT, type Stave, type TabDocument, TECHNIQUES } from "./model";

export type Segment = { kind: "sep" | "cell" | "end" | "pad"; text: string; column?: number; first?: boolean };
export type LineLayout = { stringIndex: number; label: string; segments: Segment[] };
export type StaveLayout = { lines: LineLayout[] }; // de cima para baixo: stringIndex 5 → 0

const END = "--";
const SEPARATOR = "--";

// Rótulo da corda: a nota da afinação sem a oitava ("Eb2" → "Eb").
export function stringLabel(note: string): string {
  return note.replace(/\d+$/, "");
}

const columnWidth = (stave: Stave, index: number) =>
  Math.max(1, ...stave.columns[index].map((token) => token.length));

// Separador antes da coluna: some quando a técnica liga as notas.
function separatorBefore(stave: Stave, index: number): string {
  const connects = (col: string[] | undefined) => col?.some((token) => CONNECTING.includes(token)) ?? false;
  if (connects(stave.columns[index]) || connects(stave.columns[index - 1])) return "";
  if (stave.columns[index].includes("v")) return "";
  return SEPARATOR;
}

export function layoutStave(stave: Stave, tuning: string[], staveWidth: number): StaveLayout {
  const labels = tuning.map(stringLabel);
  const labelWidth = Math.max(...labels.map((l) => l.length));
  const widths = stave.columns.map((_, i) => columnWidth(stave, i));
  const separators = stave.columns.map((_, i) => separatorBefore(stave, i));

  const lines: LineLayout[] = [];
  for (let stringIndex = STRING_COUNT - 1; stringIndex >= 0; stringIndex--) {
    const segments: Segment[] = [];
    let length = 0;

    stave.columns.forEach((column, i) => {
      if (separators[i] !== "") {
        segments.push({ kind: "sep", text: separators[i], column: i });
        length += separators[i].length;
      }
      const token = column[stringIndex] ?? "";
      const text = token.padEnd(widths[i], "-") || "-".repeat(widths[i]);
      segments.push({ kind: "cell", text, column: i });
      length += text.length;
    });

    // Dois segmentos de um caractere: com o cursor no fim, só o primeiro fica
    // destacado (antes o destaque cobria os dois e virava um bloco largo).
    END.split("").forEach((char, index) => {
      segments.push({ kind: "end", text: char, first: index === 0 });
    });
    length += END.length;

    if (length < staveWidth) {
      segments.push({ kind: "pad", text: "-".repeat(staveWidth - length) });
    }

    lines.push({ stringIndex, label: labels[stringIndex].padEnd(labelWidth, " "), segments });
  }
  return { lines };
}

export function staveLines(layout: StaveLayout): string[] {
  return layout.lines.map((line) => line.label + "|" + line.segments.map((s) => s.text).join(""));
}

const LEGEND = Object.entries(TECHNIQUES)
  .map(([token, name]) => `(${token}) ${name}`)
  .join("  ");

export function renderTabText(
  doc: TabDocument,
  tuning: string[],
  header?: { title: string; tuningLabel: string; bpm: number },
): string {
  const parts: string[] = [];
  if (header) {
    parts.push(header.title, `Afinação: ${header.tuningLabel} · BPM: ${header.bpm}`, "", LEGEND, "");
  }
  doc.staves.forEach((stave, i) => {
    parts.push(`Pauta ${i + 1}:`, "", ...staveLines(layoutStave(stave, tuning, doc.staveWidth)), "");
  });
  return parts.join("\n").trimEnd() + "\n";
}

// Quantos caracteres a linha ocupa (sem o rótulo e o "|"), antes do
// preenchimento. Usado para saber quando começar um stave novo.
export function staveContentWidth(stave: Stave): number {
  return stave.columns.reduce(
    (total, _, i) => total + separatorBefore(stave, i).length + columnWidth(stave, i),
    END.length,
  );
}
