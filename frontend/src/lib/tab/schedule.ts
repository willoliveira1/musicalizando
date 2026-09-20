import type { NoteEvent } from "../audio/engine";
import { fretMidi } from "../music/notes";
import { CONNECTING, STRING_COUNT, isTechniqueColumn, type TabDocument } from "./model";

export type PlayStep = { time: number; stave: number; column: number };

export type Schedule = { events: NoteEvent[]; steps: PlayStep[]; duration: number };

export type Position = { stave: number; column: number };

const LIGADA_VELOCITY = 60; // hammer-on, pull-off, slide, bend: mais fraca
const NORMAL_VELOCITY = 100;
const MAX_DURATION_STEPS = 4;

// Cada coluna vale uma colcheia; speed é só para estudar devagar, sem mexer no BPM salvo.
export function stepSeconds(bpm: number, speed: number): number {
  return 60 / (bpm * speed) / 2;
}

const before = (a: Position, b: Position) => a.stave < b.stave || (a.stave === b.stave && a.column < b.column);

export function buildSchedule(
  doc: TabDocument,
  tuning: string[],
  bpm: number,
  speed: number,
  from?: Position,
  to?: Position,
): Schedule {
  const step = stepSeconds(bpm, speed);
  const pending: (string | null)[] = Array.from({ length: STRING_COUNT }, () => null);
  const started: { midi: number; time: number; velocity: number; string: number }[] = [];
  const steps: PlayStep[] = [];
  let time = 0;

  for (const [staveIndex, stave] of doc.staves.entries()) {
    for (const [columnIndex, column] of stave.columns.entries()) {
      const here = { stave: staveIndex, column: columnIndex };
      if (from && before(here, from)) continue;
      if (to && before(to, here)) break;

      // Coluna de técnica não ocupa tempo: ela só marca como a próxima nota soa.
      if (isTechniqueColumn(column)) {
        column.forEach((token, string) => {
          if (token !== "") pending[string] = token;
        });
        continue;
      }

      steps.push({ time, stave: staveIndex, column: columnIndex });

      column.forEach((token, string) => {
        const fret = Number(token);
        if (token !== "" && Number.isInteger(fret) && fret >= 0) {
          const ligada = pending[string] !== null && CONNECTING.includes(pending[string]);
          started.push({
            midi: fretMidi(tuning, string, fret),
            time,
            velocity: ligada ? LIGADA_VELOCITY : NORMAL_VELOCITY,
            string,
          });
        }
        pending[string] = null;
      });

      time += step;
    }
  }

  // A corda é monofônica: cada nota vai até a próxima da mesma corda.
  const events: NoteEvent[] = started.map((note, i) => {
    const next = started.slice(i + 1).find((other) => other.string === note.string);
    const until = next ? next.time - note.time : MAX_DURATION_STEPS * step;
    return {
      midi: note.midi,
      time: note.time,
      duration: Math.min(until, MAX_DURATION_STEPS * step),
      velocity: note.velocity,
    };
  });

  return { events, steps, duration: time };
}
