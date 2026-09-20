import { describe, expect, it } from "vitest";
import { TUNING_PRESETS } from "../music/tunings";
import { emptyColumn, newDocument, type Column, type Stave } from "./model";
import { buildSchedule, stepSeconds } from "./schedule";

const STANDARD = TUNING_PRESETS[0].notes;
const BPM = 120; // passo = 0,25 s

// Colunas escritas como "corda:token" (corda 0 = 6ª).
const col = (...tokens: string[]): Column => {
  const column = emptyColumn();
  for (const token of tokens) {
    const [string, value] = token.split(":");
    column[Number(string)] = value;
  }
  return column;
};

const doc = (...columns: Column[]) => ({ ...newDocument(), staves: [{ columns }] });
const docWith = (...staves: Stave[]) => ({ ...newDocument(), staves });

describe("stepSeconds", () => {
  it("cada coluna é uma colcheia", () => {
    expect(stepSeconds(120, 1)).toBe(0.25);
    expect(stepSeconds(60, 1)).toBe(0.5);
    expect(stepSeconds(120, 0.5)).toBe(0.5);
  });
});

describe("buildSchedule", () => {
  it("duas notas seguidas na mesma corda", () => {
    const { events, steps, duration } = buildSchedule(doc(col("1:5"), col("1:7")), STANDARD, BPM, 1);

    expect(events).toEqual([
      { midi: 50, time: 0, duration: 0.25, velocity: 100 },
      { midi: 52, time: 0.25, duration: 1, velocity: 100 },
    ]);
    expect(steps).toEqual([
      { time: 0, stave: 0, column: 0 },
      { time: 0.25, stave: 0, column: 1 },
    ]);
    expect(duration).toBe(0.5);
  });

  it("técnica não ocupa tempo e deixa a nota seguinte mais fraca", () => {
    const { events, steps } = buildSchedule(doc(col("1:5"), col("1:h"), col("1:7")), STANDARD, BPM, 1);

    expect(events.map((e) => [e.time, e.velocity])).toEqual([
      [0, 100],
      [0.25, 60],
    ]);
    expect(steps).toHaveLength(2); // a coluna da técnica não vira passo
  });

  it("vibrato não muda a força da nota", () => {
    const { events } = buildSchedule(doc(col("1:5"), col("1:v"), col("1:7")), STANDARD, BPM, 1);
    expect(events.map((e) => e.velocity)).toEqual([100, 100]);
  });

  it("a técnica vale só para a próxima coluna", () => {
    const { events } = buildSchedule(doc(col("1:5"), col("1:h"), col("1:7"), col("1:9")), STANDARD, BPM, 1);
    expect(events.map((e) => e.velocity)).toEqual([100, 60, 100]);
  });

  it("coluna vazia é uma pausa", () => {
    const { events } = buildSchedule(doc(col("1:5"), emptyColumn(), col("1:7")), STANDARD, BPM, 1);
    expect(events.map((e) => e.time)).toEqual([0, 0.5]);
  });

  it("acorde: as cordas da mesma coluna tocam juntas", () => {
    const { events } = buildSchedule(doc(col("1:3", "2:2", "4:1")), STANDARD, BPM, 1);
    expect(events.map((e) => e.time)).toEqual([0, 0, 0]);
    expect(events.map((e) => e.midi)).toEqual([48, 52, 60]);
  });

  it("metade da velocidade dobra o passo", () => {
    const { events, duration } = buildSchedule(doc(col("1:5"), col("1:7")), STANDARD, BPM, 0.5);
    expect(events.map((e) => e.time)).toEqual([0, 0.5]);
    expect(duration).toBe(1);
  });

  it("de e até limitam o trecho, com os passos certos", () => {
    const document = docWith({ columns: [col("1:1"), col("1:3"), col("1:5")] }, { columns: [col("1:7")] });

    const middle = buildSchedule(document, STANDARD, BPM, 1, { stave: 0, column: 1 }, { stave: 0, column: 2 });
    expect(middle.events.map((e) => e.midi)).toEqual([48, 50]);
    expect(middle.steps).toEqual([
      { time: 0, stave: 0, column: 1 },
      { time: 0.25, stave: 0, column: 2 },
    ]);

    const fromSecondStave = buildSchedule(document, STANDARD, BPM, 1, { stave: 1, column: 0 });
    expect(fromSecondStave.steps).toEqual([{ time: 0, stave: 1, column: 0 }]);
  });

  it("toca os staves na ordem", () => {
    const document = docWith({ columns: [col("1:1")] }, { columns: [col("1:3")] });
    const { steps } = buildSchedule(document, STANDARD, BPM, 1);
    expect(steps).toEqual([
      { time: 0, stave: 0, column: 0 },
      { time: 0.25, stave: 1, column: 0 },
    ]);
  });

  it("documento vazio não gera nada", () => {
    expect(buildSchedule(newDocument(), STANDARD, BPM, 1)).toEqual({ events: [], steps: [], duration: 0 });
  });
});
