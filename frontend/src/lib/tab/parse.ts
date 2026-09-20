import { TUNING_PRESETS } from "../music/tunings";
import { STRING_COUNT, emptyColumn, type Column, type Stave } from "./model";

export type ParseResult = { staves: Stave[]; tuning: string[] | null; warnings: string[] };

// Linha de tablatura: "E|--3--5--" ou "e |-----".
const TAB_LINE = /^\s*([A-Ga-g][#b]?)\s*\|(.*)$/;

// Dentro de um cluster: números (casas) e técnicas soltas.
const SEGMENT = /\d+|[hpbrv/\\~]/g;
const KNOWN_CHARS = /[-\d hpbrv/\\~|]/;

type Block = { labels: string[]; rows: string[] };

// Junta blocos de 6 linhas de tablatura seguidas; o resto do texto é ignorado.
function findBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let labels: string[] = [];
  let rows: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    const match = TAB_LINE.exec(line);
    if (match) {
      labels.push(match[1]);
      rows.push(match[2].replace(/\|\s*$/, "").trimEnd());
      if (rows.length === STRING_COUNT) {
        blocks.push({ labels, rows });
        labels = [];
        rows = [];
      }
      continue;
    }
    // Linha que não é tablatura corta um bloco incompleto.
    labels = [];
    rows = [];
  }
  return blocks;
}

// Posições (colunas de caractere) onde alguma corda tem conteúdo, agrupadas
// em trechos vizinhos.
function clusters(rows: string[]): { start: number; end: number }[] {
  const width = Math.max(...rows.map((r) => r.length));
  const groups: { start: number; end: number }[] = [];
  let start = -1;

  for (let i = 0; i < width; i++) {
    const filled = rows.some((row) => (row[i] ?? "-") !== "-");
    if (filled && start < 0) start = i;
    if (!filled && start >= 0) {
      groups.push({ start, end: i });
      start = -1;
    }
  }
  if (start >= 0) groups.push({ start, end: width });
  return groups;
}

function blockToStave(block: Block, warnings: { unknown: number }): Stave {
  const width = Math.max(...block.rows.map((r) => r.length));
  const rows = block.rows.map((r) => r.padEnd(width, "-"));
  const columns: Column[] = [];

  for (const group of clusters(rows)) {
    // A 1ª linha do bloco é a 1ª corda (índice 5).
    const perString = rows.map((row) => {
      const piece = row.slice(group.start, group.end);
      for (const char of piece) {
        if (!KNOWN_CHARS.test(char)) warnings.unknown++;
      }
      return (piece.match(SEGMENT) ?? []).map((token) => (token === "~" ? "v" : token));
    });

    const count = Math.max(...perString.map((tokens) => tokens.length));
    for (let i = 0; i < count; i++) {
      const column = emptyColumn();
      perString.forEach((tokens, line) => {
        const stringIndex = STRING_COUNT - 1 - line;
        column[stringIndex] = tokens[i] ?? "";
      });
      columns.push(column);
    }
  }

  return { columns };
}

// Afinação pelas letras dos rótulos (a 1ª linha é a corda mais aguda).
function tuningFromLabels(labels: string[]): string[] | null {
  const written = labels.map((l) => l.toUpperCase()).reverse().join(" ");
  const preset = TUNING_PRESETS.find(
    (p) =>
      p.notes
        .map((note) => note.replace(/\d+$/, "").toUpperCase())
        .join(" ") === written,
  );
  return preset ? preset.notes : null;
}

// Lê uma tablatura em texto (por exemplo copiada de um site).
export function parseAsciiTab(text: string): ParseResult {
  const blocks = findBlocks(text);
  const warnings: string[] = [];
  const unknown = { unknown: 0 };

  if (blocks.length === 0) {
    return { staves: [], tuning: null, warnings: ["Nenhuma tablatura encontrada no texto."] };
  }

  const staves = blocks.map((block) => blockToStave(block, unknown));
  const tuning = tuningFromLabels(blocks[0].labels);

  if (!tuning) {
    warnings.push("Afinação não reconhecida, usando a padrão.");
  }
  if (unknown.unknown > 0) {
    warnings.push(`${unknown.unknown} caractere(s) não reconhecido(s) foram ignorados.`);
  }
  return { staves, tuning, warnings };
}
