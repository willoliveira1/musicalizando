import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLogQueue, type LogEntry } from "./queue";

const now = () => "2026-09-18T12:00:00.000Z";

function setup(send: (entries: LogEntry[]) => Promise<void> = async () => {}) {
  const batches: LogEntry[][] = [];
  const queue = createLogQueue({
    now,
    send: async (entries) => {
      batches.push(entries);
      await send(entries);
    },
    maxQueue: 5,
    maxBatch: 3,
  });
  return { queue, batches };
}

const events = (batch: LogEntry[]) => batch.map((e) => e.event);

describe("createLogQueue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("manda o lote depois de 1 s", async () => {
    const { queue, batches } = setup();
    queue.push({ level: "info", event: "a" });
    queue.push({ level: "info", event: "b" });
    expect(batches).toEqual([]);

    await vi.advanceTimersByTimeAsync(1000);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toEqual([
      { time: now(), level: "info", event: "a" },
      { time: now(), level: "info", event: "b" },
    ]);
  });

  it("manda na hora ao chegar no tamanho máximo do lote", async () => {
    const { queue, batches } = setup();
    for (const e of ["a", "b", "c"]) queue.push({ level: "info", event: e });
    await vi.advanceTimersByTimeAsync(0);
    expect(batches.map(events)).toEqual([["a", "b", "c"]]);
  });

  it("flush manda o que tem, em lotes", async () => {
    const { queue, batches } = setup();
    for (const e of ["a", "b"]) queue.push({ level: "info", event: e });
    await queue.flush();
    expect(batches.map(events)).toEqual([["a", "b"]]);

    await vi.advanceTimersByTimeAsync(2000);
    expect(batches).toHaveLength(1); // o timer foi cancelado
  });

  it("fila cheia descarta as mais antigas e avisa com log.dropped", async () => {
    const batches: LogEntry[][] = [];
    const queue = createLogQueue({ now, send: async (b) => void batches.push(b), maxQueue: 3, maxBatch: 10 });
    for (const e of ["a", "b", "c", "d", "e"]) queue.push({ level: "info", event: e });
    await queue.flush();

    expect(batches.map(events)).toEqual([["log.dropped", "c", "d", "e"]]);
    expect(batches[0][0]).toMatchObject({ level: "warn", fields: { count: 2 } });
  });

  it("envio que falha não é repetido e vira log.send_failed no lote seguinte", async () => {
    let fail = true;
    const { queue, batches } = setup(async () => {
      if (fail) throw new Error("sem backend");
    });
    queue.push({ level: "error", event: "a" });
    await queue.flush();
    fail = false;

    queue.push({ level: "info", event: "b" });
    await queue.flush();

    expect(batches.map(events)).toEqual([["a"], ["log.send_failed", "b"]]);
    expect(batches[1][0]).toMatchObject({ level: "warn", fields: { count: 1 } });
  });

  it("não manda nada com a fila vazia", async () => {
    const { queue, batches } = setup();
    await queue.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(batches).toEqual([]);
  });
});
