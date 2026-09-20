import { STANDARD_TUNING, fretMidi } from "../music/notes";
import type { NoteEvent } from "./engine";

export type PlayMode = "strum" | "arpeggio";

const SETTINGS: Record<PlayMode, { gap: number; duration: number }> = {
  strum: { gap: 0.03, duration: 2.5 },
  arpeggio: { gap: 0.35, duration: 1.5 },
};

// Notas de um shape, da 6ª para a 1ª corda; cordas abafadas não soam.
export function chordEvents(frets: number[], mode: PlayMode, tuning: string[] = STANDARD_TUNING): NoteEvent[] {
  const { gap, duration } = SETTINGS[mode];
  const sounding = frets.flatMap((fret, i) => (fret >= 0 ? [fretMidi(tuning, i, fret)] : []));
  return sounding.map((midi, order) => ({ midi, time: Number((order * gap).toFixed(3)), duration }));
}
