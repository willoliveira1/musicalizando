// O dicionário guarda tudo com sustenido; o usuário pode ver com bemol.
export type Spelling = "sharp" | "flat";

const FLAT_OF: Record<string, string> = {
  "C#": "Db",
  "D#": "Eb",
  "F#": "Gb",
  "G#": "Ab",
  "A#": "Bb",
};

// Uma nota isolada: "D#" → "Eb" (com bemol); "C" e "E" não mudam.
export function displayNote(note: string, spelling: Spelling): string {
  return spelling === "flat" ? (FLAT_OF[note] ?? note) : note;
}

// Um nome de acorde inteiro, incluindo o baixo invertido:
// "D#m7" → "Ebm7", "C/A#" → "C/Bb".
export function displayChordName(name: string, spelling: Spelling): string {
  if (spelling !== "flat") return name;
  return name.replace(/([A-G]#?)/g, (note) => displayNote(note, spelling));
}
