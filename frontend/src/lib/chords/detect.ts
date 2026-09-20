import { SHARP_NAMES, STANDARD_TUNING, fretMidi } from "../music/notes";

export type Candidate = { root: string; suffix: string; name: string };

// Modelos de acorde: semitons acima da tônica.
const TEMPLATES: { suffix: string; semitones: number[] }[] = [
  { suffix: "5", semitones: [0, 7] },
  { suffix: "major", semitones: [0, 4, 7] },
  { suffix: "minor", semitones: [0, 3, 7] },
  { suffix: "dim", semitones: [0, 3, 6] },
  { suffix: "aug", semitones: [0, 4, 8] },
  { suffix: "sus2", semitones: [0, 2, 7] },
  { suffix: "sus4", semitones: [0, 5, 7] },
  { suffix: "7", semitones: [0, 4, 7, 10] },
  { suffix: "maj7", semitones: [0, 4, 7, 11] },
  { suffix: "m7", semitones: [0, 3, 7, 10] },
  { suffix: "7sus4", semitones: [0, 5, 7, 10] },
  { suffix: "dim7", semitones: [0, 3, 6, 9] },
  { suffix: "m7b5", semitones: [0, 3, 6, 10] },
  { suffix: "6", semitones: [0, 4, 7, 9] },
  { suffix: "m6", semitones: [0, 3, 7, 9] },
  { suffix: "add9", semitones: [0, 2, 4, 7] },
  { suffix: "madd9", semitones: [0, 2, 3, 7] },
  { suffix: "9", semitones: [0, 2, 4, 7, 10] },
  { suffix: "m9", semitones: [0, 2, 3, 7, 10] },
];

// Mesma regra do backend (chords.DisplayName).
function displayName(root: string, suffix: string): string {
  if (suffix === "major") return root;
  if (suffix === "minor") return `${root}m`;
  return root + suffix;
}

const sortedKey = (pitches: Iterable<number>) => [...new Set(pitches)].sort((a, b) => a - b).join(",");

// Que acordes essa forma pode ser, do mais provável ao menos provável.
// allowedSuffixes limita aos tipos que o dicionário conhece.
export function detectChord(frets: number[], allowedSuffixes?: string[], tuning: string[] = STANDARD_TUNING): Candidate[] {
  const sounding = frets.flatMap((fret, i) => (fret >= 0 ? [fretMidi(tuning, i, fret) % 12] : []));
  if (sounding.length < 2) return [];

  const bass = sounding[0];
  const pitches = new Set(sounding);
  const key = sortedKey(pitches);

  type Match = Candidate & { exact: boolean; size: number };
  const matches: Match[] = [];

  for (const pitch of pitches) {
    for (const template of TEMPLATES) {
      if (allowedSuffixes && !allowedSuffixes.includes(template.suffix)) continue;

      const full = sortedKey(template.semitones.map((s) => (pitch + s) % 12));
      // Acordes de 4 notas ou mais costumam ser tocados sem a quinta.
      const withoutFifth =
        template.semitones.length >= 4
          ? sortedKey(template.semitones.filter((s) => s !== 7).map((s) => (pitch + s) % 12))
          : null;

      if (key === full || key === withoutFifth) {
        const root = SHARP_NAMES[pitch];
        matches.push({
          root,
          suffix: template.suffix,
          name: displayName(root, template.suffix),
          exact: key === full,
          size: template.semitones.length,
        });
      }
    }
  }

  matches.sort(
    (a, b) =>
      Number(SHARP_NAMES.indexOf(b.root) === bass) - Number(SHARP_NAMES.indexOf(a.root) === bass) ||
      Number(b.exact) - Number(a.exact) ||
      a.size - b.size,
  );

  return matches.map(({ root, suffix, name }) => ({ root, suffix, name }));
}
