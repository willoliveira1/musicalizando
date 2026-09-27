// Quantas cordas o instrumento tem: violão 6, baixo e ukulele 4. Quem manda é
// a afinação da tablatura (tuning.length) — este valor é só o padrão de quem
// não informa (Etapa 22).
export const DEFAULT_STRING_COUNT = 6;
export const MAX_FRET = 24;

// "" (vazio) | "0".."24" | técnica
export type Token = string;

// Um token por corda; índice 0 = corda de número mais alto (a de cima no
// braço): a 6ª do violão, a 4ª do baixo e do ukulele. No violão essa é também
// a mais grave; no ukulele com afinação padrão, não (o sol é agudo).
export type Column = Token[];

export type Stave = { columns: Column[] };

export type TabDocument = {
  version: 1;
  staveWidth: number; // largura mínima de cada linha
  staves: Stave[];
};

export const TECHNIQUES = {
  "/": "Slide Up",
  "\\": "Slide Down",
  h: "Hammer On",
  p: "Pull Off",
  b: "Bend",
  r: "Release",
  v: "Vibrato",
} as const;

export type Technique = keyof typeof TECHNIQUES;

// Técnicas que ligam a nota anterior à seguinte (sem traços em volta).
export const CONNECTING: string[] = ["/", "\\", "h", "p", "b", "r"];

export const DEFAULT_STAVE_WIDTH = 60;

export function emptyColumn(strings: number = DEFAULT_STRING_COUNT): Column {
  return Array.from({ length: strings }, () => "");
}

export function newDocument(): TabDocument {
  return { version: 1, staveWidth: DEFAULT_STAVE_WIDTH, staves: [{ columns: [] }] };
}

// resizeDocument troca o número de cordas de uma tablatura pronta (mudar de
// violão para baixo, por exemplo). Encolhendo, as cordas que sobram — as mais
// agudas — são perdidas; por isso a tela pergunta antes. Crescendo, as novas
// entram vazias.
export function resizeDocument(doc: TabDocument, strings: number): TabDocument {
  return {
    ...doc,
    staves: doc.staves.map((stave) => ({
      columns: stave.columns.map((column) =>
        Array.from({ length: strings }, (_, i) => column[i] ?? ""),
      ),
    })),
  };
}

// Se alguma nota seria perdida ao encolher para `strings` cordas.
export function losesNotes(doc: TabDocument, strings: number): boolean {
  return doc.staves.some((stave) =>
    stave.columns.some((column) => column.slice(strings).some((token) => token !== "")),
  );
}

export function isTechnique(token: Token): boolean {
  return token !== "" && token in TECHNIQUES;
}

// Coluna só de técnica (nenhum número).
export function isTechniqueColumn(col: Column): boolean {
  return col.some(isTechnique) && !col.some((token) => token !== "" && !isTechnique(token));
}
