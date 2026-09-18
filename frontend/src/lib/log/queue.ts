export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogEntry = { time: string; level: LogLevel; event: string; fields?: Record<string, unknown> };

export type LogQueue = {
  push(entry: Omit<LogEntry, "time">): void;
  flush(): Promise<void>;
};

// Fila que junta entradas e manda em lotes: a cada flushMs, ao chegar em
// maxBatch e em flush(). Guarda no máximo maxQueue entradas; acima disso
// descarta as mais antigas e avisa com "log.dropped". Envio que falha é
// descartado (sem nova tentativa, para não acumular nem entrar em laço) e o
// aviso "log.send_failed" vai no próximo lote.
export function createLogQueue(opts: {
  send: (entries: LogEntry[]) => Promise<void>;
  now: () => string;
  flushMs?: number;
  maxBatch?: number;
  maxQueue?: number;
}): LogQueue {
  const { send, now, flushMs = 1000, maxBatch = 50, maxQueue = 500 } = opts;
  let queue: LogEntry[] = [];
  let dropped = 0;
  let failed = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function notices(): LogEntry[] {
    const out: LogEntry[] = [];
    if (dropped > 0) {
      out.push({ time: now(), level: "warn", event: "log.dropped", fields: { count: dropped } });
      dropped = 0;
    }
    if (failed > 0) {
      out.push({ time: now(), level: "warn", event: "log.send_failed", fields: { count: failed } });
      failed = 0;
    }
    return out;
  }

  async function sendBatch(batch: LogEntry[]) {
    try {
      await send(batch);
    } catch {
      failed += batch.length;
    }
  }

  async function flush() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const pending: Promise<void>[] = [];
    while (queue.length > 0) {
      const head = notices();
      const batch = [...head, ...queue.splice(0, Math.max(1, maxBatch - head.length))];
      pending.push(sendBatch(batch));
    }
    await Promise.all(pending);
  }

  function push(entry: Omit<LogEntry, "time">) {
    if (queue.length >= maxQueue) {
      queue.shift();
      dropped++;
    }
    queue.push({ ...entry, time: now() });
    if (queue.length >= maxBatch) {
      void flush();
    } else if (timer === null) {
      timer = setTimeout(() => void flush(), flushMs);
    }
  }

  return { push, flush };
}
