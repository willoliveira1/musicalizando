// Geometria do diagrama de acorde. Casas absolutas; índice 0 = 6ª corda.

export type DiagramWindow = { start: number; rows: number };

export type BarreSpan = { fret: number; from: number; to: number };

// start: 1 se a maior casa pressionada for <= 4; senão a menor casa pressionada
// (x35553 aparece a partir da 3ª, com o rótulo "3ª"; decidido com o usuário).
// rows: max(5, maiorCasa - start + 1).
export function diagramWindow(frets: number[]): DiagramWindow {
  const pressed = frets.filter((f) => f > 0);
  if (pressed.length === 0) {
    return { start: 1, rows: 5 };
  }
  const max = Math.max(...pressed);
  const start = max <= 4 ? 1 : Math.min(...pressed);
  return { start, rows: Math.max(5, max - start + 1) };
}

// Para cada casa com pestana: da menor à maior corda (índice) cuja casa é igual
// à da pestana. Pestana sem nenhuma corda nessa casa é ignorada.
export function barreSpans(frets: number[], barres: number[]): BarreSpan[] {
  const spans: BarreSpan[] = [];
  for (const fret of barres) {
    const strings = frets.flatMap((f, i) => (f === fret ? [i] : []));
    if (strings.length > 0) {
      spans.push({ fret, from: Math.min(...strings), to: Math.max(...strings) });
    }
  }
  return spans;
}
