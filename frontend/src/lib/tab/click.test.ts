import { describe, expect, it } from "vitest";
import { cursorForSegment } from "./click";
import { emptyColumn, newDocument } from "./model";
import { layoutStave } from "./render";
import type { Segment } from "./render";

const alvo = { stave: 0, string: 2, columns: 5 };

describe("cursorForSegment", () => {
  it("clicar no número leva à coluna dele", () => {
    const segmento: Segment = { kind: "cell", text: "7", column: 3 };
    expect(cursorForSegment(segmento, alvo)).toEqual({ stave: 0, string: 2, column: 3 });
  });

  it("clicar nos traços antes do número leva à mesma coluna", () => {
    // O separador é desenhado antes da coluna a que pertence.
    const segmento: Segment = { kind: "sep", text: "--", column: 3 };
    expect(cursorForSegment(segmento, alvo)).toEqual({ stave: 0, string: 2, column: 3 });
  });

  it("clicar no vazio leva ao fim da pauta", () => {
    for (const segmento of [
      { kind: "end", text: "-", first: true },
      { kind: "pad", text: "------" },
      { kind: "sep", text: "--" }, // o separador do fim não tem coluna
    ] as Segment[]) {
      expect(cursorForSegment(segmento, alvo)).toEqual({ stave: 0, string: 2, column: 5 });
    }
  });

  it("leva junto a pauta e a corda de onde o clique saiu", () => {
    const segmento: Segment = { kind: "cell", text: "5", column: 1 };
    expect(cursorForSegment(segmento, { stave: 2, string: 0, columns: 9 })).toEqual({
      stave: 2,
      string: 0,
      column: 1,
    });
  });
});

describe("o fim da pauta é onde a próxima nota cai", () => {
  const tuning = ["E2", "A2", "D3", "G3", "B3", "E4"];

  it("o cursor do fim vem depois do separador", () => {
    const doc = newDocument();
    const coluna = emptyColumn(6);
    coluna[0] = "1";
    doc.staves[0].columns.push(coluna);

    const linha = layoutStave(doc.staves[0], tuning, 0).lines[5]; // corda 6ª (índice 0)
    const textos = linha.segments.map((s) => `${s.kind}:${s.text}`);

    // Separador, casa "1", separador de novo e só então o cursor — é aí que a
    // próxima nota cairia ao digitar.
    expect(textos).toEqual(["sep:--", "cell:1", "sep:--", "end:-"]);
    const cursor = linha.segments.find((s) => s.kind === "end");
    expect(cursor?.first).toBe(true);
  });

  it("com técnica ligando as notas, o fim vem colado", () => {
    const doc = newDocument();
    const nota = emptyColumn(6);
    nota[0] = "5";
    const tecnica = emptyColumn(6);
    tecnica[0] = "h";
    doc.staves[0].columns.push(nota, tecnica);

    const linha = layoutStave(doc.staves[0], tuning, 0).lines[5];
    const textos = linha.segments.map((s) => `${s.kind}:${s.text}`);
    expect(textos).toEqual(["sep:--", "cell:5", "cell:h", "end:-"]);
  });
});
