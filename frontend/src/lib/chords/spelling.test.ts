import { describe, expect, it } from "vitest";
import { displayChordName, displayNote } from "./spelling";

describe("displayNote", () => {
  it("com sustenido não muda nada", () => {
    expect(displayNote("D#", "sharp")).toBe("D#");
    expect(displayNote("C", "sharp")).toBe("C");
  });

  it("com bemol troca as cinco notas pretas", () => {
    expect(["C#", "D#", "F#", "G#", "A#"].map((n) => displayNote(n, "flat"))).toEqual(["Db", "Eb", "Gb", "Ab", "Bb"]);
  });

  it("com bemol as notas brancas não mudam", () => {
    expect(["C", "D", "E", "F", "G", "A", "B"].map((n) => displayNote(n, "flat"))).toEqual([
      "C",
      "D",
      "E",
      "F",
      "G",
      "A",
      "B",
    ]);
  });
});

describe("displayChordName", () => {
  it("com sustenido não muda nada", () => {
    expect(displayChordName("D#m7", "sharp")).toBe("D#m7");
  });

  it("troca a tônica", () => {
    expect(displayChordName("D#m7", "flat")).toBe("Ebm7");
    expect(displayChordName("A#", "flat")).toBe("Bb");
  });

  it("troca também o baixo invertido", () => {
    expect(displayChordName("C/A#", "flat")).toBe("C/Bb");
    expect(displayChordName("D#m/G#", "flat")).toBe("Ebm/Ab");
  });

  it("não mexe nas letras que fazem parte do tipo", () => {
    expect(displayChordName("Cm7b5", "flat")).toBe("Cm7b5");
    expect(displayChordName("Cadd9", "flat")).toBe("Cadd9");
    expect(displayChordName("C#maj7", "flat")).toBe("Dbmaj7");
  });
});
