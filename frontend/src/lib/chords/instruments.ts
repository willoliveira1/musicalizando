// Instrumentos que têm dicionário de acordes (Etapa 22). O baixo fica de fora:
// não existe dicionário conferido e, na prática, baixista toca notas, não
// formas — ele aparece nas tablaturas.
export type ChordInstrument = "guitar" | "ukulele";

export const CHORD_INSTRUMENTS: { id: ChordInstrument; name: string; tuning: string[] }[] = [
  { id: "guitar", name: "Violão / Guitarra", tuning: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  // Afinação padrão do ukulele, reentrante: o sol da 4ª corda é agudo.
  { id: "ukulele", name: "Ukulele", tuning: ["G4", "C4", "E4", "A4"] },
];

export function chordTuning(instrument: ChordInstrument): string[] {
  return CHORD_INSTRUMENTS.find((i) => i.id === instrument)?.tuning ?? CHORD_INSTRUMENTS[0].tuning;
}
