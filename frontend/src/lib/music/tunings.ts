export type TuningPreset = { id: string; name: string; notes: string[] };

// Índice 0 = 6ª corda (mais grave).
export const TUNING_PRESETS: TuningPreset[] = [
  { id: "standard", name: "Padrão (E A D G B E)", notes: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "half-down", name: "Meio tom abaixo (Eb Ab Db Gb Bb Eb)", notes: ["Eb2", "Ab2", "Db3", "Gb3", "Bb3", "Eb4"] },
  { id: "full-down", name: "Um tom abaixo (D G C F A D)", notes: ["D2", "G2", "C3", "F3", "A3", "D4"] },
  { id: "drop-d", name: "Drop D (D A D G B E)", notes: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "drop-c-sharp", name: "Drop C# (C# G# C# F# A# D#)", notes: ["C#2", "G#2", "C#3", "F#3", "A#3", "D#4"] },
  { id: "drop-c", name: "Drop C (C G C F A D)", notes: ["C2", "G2", "C3", "F3", "A3", "D4"] },
  { id: "open-g", name: "Open G (D G D G B D)", notes: ["D2", "G2", "D3", "G3", "B3", "D4"] },
  { id: "open-d", name: "Open D (D A D F# A D)", notes: ["D2", "A2", "D3", "F#3", "A3", "D4"] },
  { id: "open-e", name: "Open E (E B E G# B E)", notes: ["E2", "B2", "E3", "G#3", "B3", "E4"] },
  { id: "dadgad", name: "DADGAD", notes: ["D2", "A2", "D3", "G3", "A3", "D4"] },
];

export const CUSTOM_TUNING_ID = "custom";
export const NOTE_WITH_OCTAVE = /^[A-G](#|b)?[0-8]$/;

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
