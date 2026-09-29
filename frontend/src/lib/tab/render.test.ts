import { describe, expect, it } from "vitest";
import { TUNING_PRESETS } from "../music/tunings";
import { newDocument, type Stave } from "./model";
import { layoutStave, renderTabText, staveLines } from "./render";

const STANDARD = TUNING_PRESETS[0].notes;
const HALF_DOWN = TUNING_PRESETS[1].notes;

// índice: 0 = E grave, 1 = A, 2 = D, 3 = G, 4 = B, 5 = e agudo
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

// Só na corda A: 5 h 7 p 5 · 7 b 9 r 7 · 5 / 7 · 7 v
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

describe("layoutStave / staveLines", () => {
  it("golden 1: o formato que o usuário pediu", () => {
    expect(staveLines(layoutStave(golden1, STANDARD, 30))).toEqual([
      "E|-------------------------------",
      "B|-----------10------------------",
      "G|--------5----------------------",
      "D|-------------------15--14--3---",
      "A|--1--3---------12--------------",
      "E|-------------------------------",
    ]);
  });

  it("golden 2: técnicas ligam as notas, sem traços no meio", () => {
    const lines = staveLines(layoutStave(golden2, STANDARD, 20));
    expect(lines[4]).toBe("A|--5h7p5--7b9r7--5/7--7v---");
    // 26 caracteres: as colunas mais o separador e a casa da próxima nota.
    expect(lines[4]).toHaveLength(2 + 26);
    for (const i of [0, 1, 2, 3, 5]) {
      expect(lines[i]).toBe(lines[i][0] + "|" + "-".repeat(26));
    }
  });

  it("stave vazio vira só a largura mínima", () => {
    expect(staveLines(layoutStave({ columns: [] }, STANDARD, 10))).toEqual([
      "E|----------",
      "B|----------",
      "G|----------",
      "D|----------",
      "A|----------",
      "E|----------",
    ]);
  });

  it("afinação mista alinha os rótulos", () => {
    const lines = staveLines(layoutStave({ columns: [] }, HALF_DOWN, 4));
    expect(lines.map((l) => l.slice(0, 3))).toEqual(["Eb|", "Bb|", "Gb|", "Db|", "Ab|", "Eb|"]);
  });

  it("linha maior que a largura mínima não é cortada nem preenchida", () => {
    // As colunas já ocupam 30 caracteres; com largura mínima 10 a linha sai igual.
    expect(staveLines(layoutStave(golden1, STANDARD, 10))[4]).toBe("A|--1--3---------12--------------");
    expect(staveLines(layoutStave(golden1, STANDARD, 40))[4]).toBe("A|--1--3---------12--------------" + "-".repeat(9));
  });
});

describe("renderTabText", () => {
  it("com cabeçalho traz título, afinação, BPM e a legenda", () => {
    const doc = { ...newDocument(), staveWidth: 30, staves: [golden1] };
    const text = renderTabText(doc, STANDARD, { title: "Minha tab", tuningLabel: "Padrão", bpm: 90 });
    const lines = text.split("\n");

    expect(lines[0]).toBe("Minha tab");
    expect(lines[1]).toBe("Afinação: Padrão · BPM: 90");
    expect(text).toContain("(h) Hammer On");
    expect(text).toContain("Pauta 1:");
    expect(text).toContain("A|--1--3---------12--------------");
  });

  it("sem cabeçalho começa no Stave 1 e numera os staves", () => {
    const doc = { ...newDocument(), staveWidth: 30, staves: [golden1, { columns: [] }] };
    const text = renderTabText(doc, STANDARD);
    expect(text.startsWith("Pauta 1:\n")).toBe(true);
    expect(text).toContain("Pauta 2:");
    expect(text.endsWith("\n")).toBe(true);
  });
});
