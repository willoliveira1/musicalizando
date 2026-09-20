import { describe, expect, it } from "vitest";
import { TUNING_PRESETS } from "../music/tunings";
import { newDocument, type Stave } from "./model";
import { parseAsciiTab } from "./parse";
import { renderTabText } from "./render";

const STANDARD = TUNING_PRESETS[0].notes;

const golden1: Stave = {
  columns: [
    ["", "1", "", "", "", ""],
    ["", "3", "", "", "", ""],
    ["", "", "", "5", "", ""],
    ["", "", "", "", "10", ""],
    ["", "12", "", "", "", ""],
    ["", "", "15", "", "", ""],
    ["", "", "14", "", "", ""],
    ["", "", "3", "", "", ""],
  ],
};

const golden2: Stave = {
  columns: ["5", "h", "7", "p", "5", "7", "b", "9", "r", "7", "5", "/", "7", "7", "v"].map((token) => [
    "",
    token,
    "",
    "",
    "",
    "",
  ]),
};

// Exatamente o texto que o usuário mandou, com título e legenda em volta.
const USER_TEXT = `Minha tab
Afinação: Padrão (E A D G B E) · BPM: 80

(/) Slide Up  (\\) Slide Down  (h) Hammer On

Stave 1:

E|------------------------------
B|-----------10-----------------
G|--------5---------------------
D|-------------------15--14--3--
A|--1--3---------12-------------
E|------------------------------
`;

describe("parseAsciiTab", () => {
  it("lê o exemplo do usuário, ignorando título e legenda", () => {
    const result = parseAsciiTab(USER_TEXT);
    expect(result.warnings).toEqual([]);
    expect(result.tuning).toEqual(STANDARD);
    expect(result.staves).toHaveLength(1);
    expect(result.staves[0].columns).toEqual(golden1.columns);
  });

  it("ida e volta: o texto gerado pelo app volta igual", () => {
    for (const stave of [golden1, golden2]) {
      const doc = { ...newDocument(), staveWidth: 30, staves: [stave] };
      const back = parseAsciiTab(renderTabText(doc, STANDARD));
      expect(back.staves[0].columns).toEqual(stave.columns);
    }
  });

  it("vários staves viram vários blocos", () => {
    const doc = { ...newDocument(), staveWidth: 20, staves: [golden1, golden2] };
    const back = parseAsciiTab(renderTabText(doc, STANDARD));
    expect(back.staves).toHaveLength(2);
    expect(back.staves[1].columns).toEqual(golden2.columns);
  });

  it("reconhece a afinação pelos rótulos", () => {
    const dropD = TUNING_PRESETS.find((p) => p.id === "drop-d")!;
    const doc = { ...newDocument(), staveWidth: 10, staves: [golden1] };
    expect(parseAsciiTab(renderTabText(doc, dropD.notes)).tuning).toEqual(dropD.notes);
  });

  it("afinação desconhecida avisa e devolve null", () => {
    const text = `C|--3--
C|-----
C|-----
C|-----
C|-----
C|-----`;
    const result = parseAsciiTab(text);
    expect(result.tuning).toBeNull();
    expect(result.warnings[0]).toContain("Afinação não reconhecida");
  });

  it("til vira vibrato", () => {
    const text = `E|-----
B|-----
G|-----
D|-----
A|--7~-
E|-----`;
    expect(parseAsciiTab(text).staves[0].columns.map((c) => c[1])).toEqual(["7", "v"]);
  });

  it("caracteres estranhos são ignorados, com aviso contando quantos", () => {
    const text = `E|--x--x--
B|--------
G|--------
D|--------
A|--3-----
E|--------`;
    const result = parseAsciiTab(text);
    expect(result.warnings.some((w) => w.includes("2 caractere"))).toBe(true);
  });

  it("texto sem tablatura avisa e não devolve staves", () => {
    const result = parseAsciiTab("só um texto qualquer\nsem tablatura");
    expect(result.staves).toEqual([]);
    expect(result.warnings[0]).toContain("Nenhuma tablatura");
  });
});
