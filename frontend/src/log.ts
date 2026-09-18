import { sendLogs } from "./api/logs";
import { errorFields } from "./lib/log/errors";
import { createLogQueue, type LogLevel } from "./lib/log/queue";

// Um identificador por carregamento da tela, para separar as sessões no log.
const session = crypto.randomUUID();

const queue = createLogQueue({
  send: (entries) => sendLogs(session, entries),
  now: () => new Date().toISOString(),
});

// Em produção o nível debug nem sai da tela (o Go também o descartaria).
const debugEnabled = !import.meta.env.PROD;

type Fields = Record<string, unknown>;

function write(level: LogLevel, event: string, fields?: Fields) {
  if (level === "debug" && !debugEnabled) {
    return;
  }
  queue.push(fields ? { level, event, fields } : { level, event });
}

// Eventos da tela, gravados no log do Go (source=front). Nomes e campos no
// catálogo de docs/etapas/05b-logs.md.
export const log = {
  debug: (event: string, fields?: Fields) => write("debug", event, fields),
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
  flush: () => queue.flush(),
};

export function installGlobalHandlers() {
  window.addEventListener("error", (e) => {
    log.error("js.error", { ...errorFields(e.error ?? e.message), source: e.filename, line: e.lineno });
  });
  window.addEventListener("unhandledrejection", (e) => {
    log.error("js.unhandled_rejection", errorFields(e.reason));
  });
  window.addEventListener("pagehide", () => void queue.flush());
}
