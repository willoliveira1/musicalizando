import { describe, expect, it } from "vitest";
import { analyzeShape } from "./analyze";

const notes = (frets: number[], root: string, suffix: string, spelling: "sharp" | "flat" = "sharp") =>
  analyzeShape(frets, root, suffix, spelling).strings.map((s) => s?.note ?? "x");

const intervals = (frets: number[], root: string, suffix: string) =>
  analyzeShape(frets, root, suffix).strings.map((s) => s?.interval ?? "x");

describe("analyzeShape", () => {
  it("C maior x32010", () => {
    const frets = [-1, 3, 2, 0, 1, 0];
    expect(notes(frets, "C", "major")).toEqual(["x", "C", "E", "G", "C", "E"]);
    expect(intervals(frets, "C", "major")).toEqual(["x", "1", "3", "5", "1", "3"]);
    expect(analyzeShape(frets, "C", "major").chordNotes).toEqual(["C", "E", "G"]);
  });

  it("Am7 x02010", () => {
    const frets = [-1, 0, 2, 0, 1, 0];
    expect(notes(frets, "A", "m7")).toEqual(["x", "A", "E", "G", "C", "E"]);
    expect(intervals(frets, "A", "m7")).toEqual(["x", "1", "5", "b7", "b3", "5"]);
  });

  it("A# maior x13331: com bemol vira Bb", () => {
    const frets = [-1, 1, 3, 3, 3, 1];
    expect(notes(frets, "A#", "major")).toEqual(["x", "A#", "F", "A#", "D", "F"]);
    expect(notes(frets, "A#", "major", "flat")).toEqual(["x", "Bb", "F", "Bb", "D", "F"]);
    expect(intervals(frets, "A#", "major")).toEqual(["x", "1", "5", "1", "3", "5"]);
  });

  it("F#m 244222", () => {
    const frets = [2, 4, 4, 2, 2, 2];
    expect(notes(frets, "F#", "minor")).toEqual(["F#", "C#", "F#", "A", "C#", "F#"]);
    expect(intervals(frets, "F#", "minor")).toEqual(["1", "5", "1", "b3", "5", "1"]);
  });

  it("acorde com baixo invertido: o intervalo continua relativo à tônica", () => {
    // C/E = 032010
    const frets = [0, 3, 2, 0, 1, 0];
    expect(notes(frets, "C", "/E")).toEqual(["E", "C", "E", "G", "C", "E"]);
    expect(intervals(frets, "C", "/E")).toEqual(["3", "1", "3", "5", "1", "3"]);
  });

  it("corda abafada não entra nas notas do acorde", () => {
    expect(analyzeShape([-1, -1, 0, 2, 3, 2], "D", "major").chordNotes).toEqual(["D", "A", "F#"]);
  });
});
