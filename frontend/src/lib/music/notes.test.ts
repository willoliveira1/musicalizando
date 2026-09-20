import { describe, expect, it } from "vitest";
import { fretMidi, midiToName, noteToMidi, pitchClassOf, STANDARD_TUNING } from "./notes";

describe("pitchClassOf", () => {
  it("aceita as duas grafias", () => {
    expect(pitchClassOf("C")).toBe(0);
    expect(pitchClassOf("C#")).toBe(1);
    expect(pitchClassOf("Db")).toBe(1);
    expect(pitchClassOf("E")).toBe(4);
    expect(pitchClassOf("Cb")).toBe(11);
    expect(pitchClassOf("B#")).toBe(0);
  });

  it("recusa nota inválida", () => {
    expect(() => pitchClassOf("H")).toThrow();
  });
});

describe("noteToMidi", () => {
  it("converte as notas da afinação padrão", () => {
    expect(STANDARD_TUNING.map(noteToMidi)).toEqual([40, 45, 50, 55, 59, 64]);
  });

  it("converte outras notas", () => {
    expect(noteToMidi("C4")).toBe(60);
    expect(noteToMidi("Eb2")).toBe(39);
    expect(noteToMidi("F#3")).toBe(54);
  });

  it("recusa nota sem oitava", () => {
    expect(() => noteToMidi("C")).toThrow();
  });
});

describe("midiToName", () => {
  it("usa sustenido ou bemol conforme pedido", () => {
    expect(midiToName(61, false)).toBe("C#");
    expect(midiToName(61, true)).toBe("Db");
    expect(midiToName(64, true)).toBe("E");
  });
});

describe("fretMidi", () => {
  it("soma a casa à corda solta", () => {
    expect(fretMidi(STANDARD_TUNING, 0, 3)).toBe(43); // 6ª corda, 3ª casa = G2
    expect(fretMidi(STANDARD_TUNING, 5, 0)).toBe(64); // 1ª corda solta = E4
  });
});
