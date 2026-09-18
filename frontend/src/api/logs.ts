import type { LogEntry } from "../lib/log/queue";

// Usa fetch direto, e não o request do client.ts: uma falha aqui não pode
// gerar "api.failed" (viraria outro log e entraria em laço). keepalive deixa o
// envio terminar mesmo com a janela fechando.
export async function sendLogs(session: string, entries: LogEntry[]): Promise<void> {
  const res = await fetch("/api/logs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session, entries }),
    keepalive: true,
  });
  if (!res.ok) {
    throw new Error(`POST /api/logs respondeu ${res.status}`);
  }
}
