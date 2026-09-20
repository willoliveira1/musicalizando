import { describe, expect, it } from "vitest";
import { barreSpans, diagramWindow } from "./diagram";

describe("diagramWindow", () => {
  it("acorde perto do nut começa na 1ª casa", () => {
    expect(diagramWindow([-1, 3, 2, 0, 1, 0])).toEqual({ start: 1, rows: 5 });
  });

  it("acorde mais acima começa na menor casa pressionada", () => {
    expect(diagramWindow([-1, 3, 5, 5, 5, 3])).toEqual({ start: 3, rows: 5 });
  });

  it("maior casa 4 ainda começa no nut", () => {
    expect(diagramWindow([-1, 2, 4, 4, 3, 2])).toEqual({ start: 1, rows: 5 });
  });

  it("maior casa 5 com corda solta começa na menor casa", () => {
    expect(diagramWindow([-1, 3, 0, 0, 5, 5])).toEqual({ start: 3, rows: 5 });
  });

  it("abertura grande aumenta o número de casas", () => {
    expect(diagramWindow([6, -1, -1, 6, 10, 11])).toEqual({ start: 6, rows: 6 });
  });

  it("só cordas soltas e abafadas", () => {
    expect(diagramWindow([-1, 0, 0, 0, 0, 0])).toEqual({ start: 1, rows: 5 });
  });
});

describe("barreSpans", () => {
  it("F com pestana na 1ª cobre todas as cordas", () => {
    expect(barreSpans([1, 3, 3, 2, 1, 1], [1])).toEqual([{ fret: 1, from: 0, to: 5 }]);
  });

  it("Bm com pestana na 2ª começa na 5ª corda", () => {
    expect(barreSpans([-1, 2, 4, 4, 3, 2], [2])).toEqual([{ fret: 2, from: 1, to: 5 }]);
  });

  it("sem pestana", () => {
    expect(barreSpans([-1, 3, 2, 0, 1, 0], [])).toEqual([]);
  });

  it("pestana sem corda na casa é ignorada", () => {
    expect(barreSpans([-1, 3, 2, 0, 1, 0], [7])).toEqual([]);
  });
});
