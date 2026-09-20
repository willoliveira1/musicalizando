export const STRING_COUNT = 6;
export const MAX_FRET = 24;

// "" (vazio) | "0".."24" | técnica
export type Token = string;

// 6 tokens; índice 0 = 6ª corda (grave) … 5 = 1ª corda (aguda)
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

export function emptyColumn(): Column {
  return Array.from({ length: STRING_COUNT }, () => "");
}

export function newDocument(): TabDocument {
  return { version: 1, staveWidth: DEFAULT_STAVE_WIDTH, staves: [{ columns: [] }] };
}

export function isTechnique(token: Token): boolean {
  return token !== "" && token in TECHNIQUES;
}

// Coluna só de técnica (nenhum número).
export function isTechniqueColumn(col: Column): boolean {
  return col.some(isTechnique) && !col.some((token) => token !== "" && !isTechnique(token));
}
