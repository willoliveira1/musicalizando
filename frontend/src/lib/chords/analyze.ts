import { intervalName } from "../music/intervals";
import { STANDARD_TUNING, fretMidi, midiToName, pitchClassOf } from "../music/notes";
import type { Spelling } from "./spelling";

export type StringInfo = { note: string; interval: string } | null; // null = corda abafada

export type ShapeAnalysis = {
  strings: StringInfo[]; // índice 0 = 6ª corda
  chordNotes: string[]; // notas distintas, na ordem em que aparecem da 6ª para a 1ª
};

// Nome e função de cada corda. A grafia (sustenido ou bemol) vem da escolha do
// usuário; os intervalos são sempre relativos à tônica do acorde, mesmo nos
// acordes com baixo invertido (/E).
export function analyzeShape(
  frets: number[],
  root: string,
  suffix: string,
  spelling: Spelling = "sharp",
  tuning: string[] = STANDARD_TUNING,
): ShapeAnalysis {
  const flats = spelling === "flat";
  const rootPitch = pitchClassOf(root);
  const chordNotes: string[] = [];

  const strings = frets.map((fret, i) => {
    if (fret < 0) return null;
    const midi = fretMidi(tuning, i, fret);
    const note = midiToName(midi, flats);
    if (!chordNotes.includes(note)) {
      chordNotes.push(note);
    }
    return { note, interval: intervalName(midi - rootPitch, suffix) };
  });

  return { strings, chordNotes };
}
