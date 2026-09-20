// Nomes das 12 notas, nas duas grafias (índice = pitch class).
export const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export const STANDARD_TUNING = ["E2", "A2", "D3", "G3", "B3", "E4"]; // 6ª → 1ª corda

const BASE_PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// "C#" → 1, "Db" → 1, "E" → 4. Aceita as duas grafias.
export function pitchClassOf(name: string): number {
  const letter = name[0]?.toUpperCase() ?? "";
  const base = BASE_PITCH[letter];
  if (base === undefined) {
    throw new Error(`Nota inválida: ${name}`);
  }
  let pitch = base;
  for (const accidental of name.slice(1)) {
    if (accidental === "#") pitch++;
    else if (accidental === "b") pitch--;
  }
  return ((pitch % 12) + 12) % 12;
}

// "E2" → 40, "C4" → 60, "Eb2" → 39, "F#3" → 54.
export function noteToMidi(note: string): number {
  const match = /^([A-Ga-g][#b]*)(-?\d+)$/.exec(note.trim());
  if (!match) {
    throw new Error(`Nota com oitava inválida: ${note}`);
  }
  return (Number(match[2]) + 1) * 12 + pitchClassOf(match[1]);
}

// 61 → "C#" ou "Db" (sem a oitava).
export function midiToName(midi: number, flats: boolean): string {
  const names = flats ? FLAT_NAMES : SHARP_NAMES;
  return names[((midi % 12) + 12) % 12];
}

// Nota (MIDI) de uma corda numa casa; índice 0 = 6ª corda.
export function fretMidi(tuning: string[], stringIndex: number, fret: number): number {
  return noteToMidi(tuning[stringIndex]) + fret;
}
