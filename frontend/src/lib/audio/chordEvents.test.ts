import { describe, expect, it } from "vitest";
import { chordEvents } from "./chordEvents";

const C_MAJOR = [-1, 3, 2, 0, 1, 0];

describe("chordEvents", () => {
  it("batida: as notas do acorde, quase juntas", () => {
    const events = chordEvents(C_MAJOR, "strum");
    expect(events.map((e) => e.midi)).toEqual([48, 52, 55, 60, 64]);
    expect(events.map((e) => e.time)).toEqual([0, 0.03, 0.06, 0.09, 0.12]);
    expect(new Set(events.map((e) => e.duration))).toEqual(new Set([2.5]));
  });

  it("arpejo: uma corda a cada 0,35 s", () => {
    const events = chordEvents(C_MAJOR, "arpeggio");
    expect(events.map((e) => e.time)).toEqual([0, 0.35, 0.7, 1.05, 1.4]);
    expect(new Set(events.map((e) => e.duration))).toEqual(new Set([1.5]));
  });

  it("cordas abafadas não soam", () => {
    expect(chordEvents([-1, -1, 0, 2, 3, 2], "strum").map((e) => e.midi)).toEqual([50, 57, 62, 66]);
  });

  it("shape sem nenhuma corda soando não gera nada", () => {
    expect(chordEvents([-1, -1, -1, -1, -1, -1], "strum")).toEqual([]);
  });
});
