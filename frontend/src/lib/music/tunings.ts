// Instrumentos e afinações (Etapa 22). Índice 0 = corda de número mais alto,
// a de cima no braço: a 6ª do violão, a 4ª do baixo e do ukulele. No violão e
// no baixo essa é também a mais grave; no ukulele com afinação padrão, não —
// o sol da 4ª corda é agudo (afinação reentrante).

export type Instrument = "guitar" | "bass" | "ukulele";

export type TuningPreset = { id: string; name: string; notes: string[]; instrument: Instrument };

export const INSTRUMENTS: { id: Instrument; name: string; strings: number }[] = [
  { id: "guitar", name: "Violão / Guitarra", strings: 6 },
  { id: "bass", name: "Baixo", strings: 4 },
  { id: "ukulele", name: "Ukulele", strings: 4 },
];

export const TUNING_PRESETS: TuningPreset[] = [
  // Violão e guitarra.
  { id: "standard", name: "Padrão (E A D G B E)", notes: ["E2", "A2", "D3", "G3", "B3", "E4"], instrument: "guitar" },
  {
    id: "half-down",
    name: "Meio tom abaixo (Eb Ab Db Gb Bb Eb)",
    notes: ["Eb2", "Ab2", "Db3", "Gb3", "Bb3", "Eb4"],
    instrument: "guitar",
  },
  { id: "full-down", name: "Um tom abaixo (D G C F A D)", notes: ["D2", "G2", "C3", "F3", "A3", "D4"], instrument: "guitar" },
  { id: "drop-d", name: "Drop D (D A D G B E)", notes: ["D2", "A2", "D3", "G3", "B3", "E4"], instrument: "guitar" },
  {
    id: "drop-c-sharp",
    name: "Drop C# (C# G# C# F# A# D#)",
    notes: ["C#2", "G#2", "C#3", "F#3", "A#3", "D#4"],
    instrument: "guitar",
  },
  { id: "drop-c", name: "Drop C (C G C F A D)", notes: ["C2", "G2", "C3", "F3", "A3", "D4"], instrument: "guitar" },
  { id: "open-g", name: "Open G (D G D G B D)", notes: ["D2", "G2", "D3", "G3", "B3", "D4"], instrument: "guitar" },
  { id: "open-d", name: "Open D (D A D F# A D)", notes: ["D2", "A2", "D3", "F#3", "A3", "D4"], instrument: "guitar" },
  { id: "open-e", name: "Open E (E B E G# B E)", notes: ["E2", "B2", "E3", "G#3", "B3", "E4"], instrument: "guitar" },
  { id: "dadgad", name: "DADGAD", notes: ["D2", "A2", "D3", "G3", "A3", "D4"], instrument: "guitar" },

  // Baixo (4 cordas).
  { id: "bass-standard", name: "Padrão (E A D G)", notes: ["E1", "A1", "D2", "G2"], instrument: "bass" },
  { id: "bass-drop-d", name: "Drop D (D A D G)", notes: ["D1", "A1", "D2", "G2"], instrument: "bass" },
  { id: "bass-half-down", name: "Meio tom abaixo (Eb Ab Db Gb)", notes: ["Eb1", "Ab1", "Db2", "Gb2"], instrument: "bass" },

  // Ukulele (4 cordas). O padrão é reentrante: o sol é agudo.
  { id: "ukulele-standard", name: "Padrão (G C E A)", notes: ["G4", "C4", "E4", "A4"], instrument: "ukulele" },
  { id: "ukulele-low-g", name: "Sol grave (G C E A)", notes: ["G3", "C4", "E4", "A4"], instrument: "ukulele" },
  { id: "ukulele-baritone", name: "Barítono (D G B E)", notes: ["D3", "G3", "B3", "E4"], instrument: "ukulele" },
];

export const CUSTOM_TUNING_ID = "custom";
export const NOTE_WITH_OCTAVE = /^[A-G](#|b)?[0-8]$/;

export function instrumentOf(id: string): Instrument {
  return INSTRUMENTS.some((i) => i.id === id) ? (id as Instrument) : "guitar";
}

export function stringCountOf(instrument: Instrument): number {
  return INSTRUMENTS.find((i) => i.id === instrument)?.strings ?? 6;
}

export function presetsFor(instrument: Instrument): TuningPreset[] {
  return TUNING_PRESETS.filter((p) => p.instrument === instrument);
}

// A afinação de quem acabou de escolher o instrumento.
export function defaultTuning(instrument: Instrument): TuningPreset {
  return presetsFor(instrument)[0];
}

export function tuningPreset(id: string): TuningPreset | undefined {
  return TUNING_PRESETS.find((p) => p.id === id);
}

// Nome para mostrar e para o texto exportado.
export function tuningLabel(id: string, notes: string[] = []): string {
  const preset = tuningPreset(id);
  if (preset) return preset.name;
  return notes.length > 0 ? `Personalizada (${notes.join(" ")})` : "Personalizada";
}

export function isValidTuningNote(note: string): boolean {
  return NOTE_WITH_OCTAVE.test(note);
}
