import { describe, expect, it, vi } from "vitest";
import { DevtoolsConnection } from "./session";

// WebSocket de mentira: guarda o que foi enviado e deixa o teste responder.
class FakeSocket {
  static OPEN = 1;
  readyState = 1;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private listeners = new Set<(e: { data: string }) => void>();

  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  addEventListener(_: "message", handler: (e: { data: string }) => void) {
    this.listeners.add(handler);
  }
  removeEventListener(_: "message", handler: (e: { data: string }) => void) {
    this.listeners.delete(handler);
  }
  // O navegador respondendo.
  receive(message: unknown) {
    for (const handler of this.listeners) handler({ data: JSON.stringify(message) });
  }
  ultimoEnviado() {
    return JSON.parse(this.sent[this.sent.length - 1]);
  }
}

async function conectar() {
  const socket = new FakeSocket();
  vi.stubGlobal("WebSocket", { OPEN: 1 });
  const promessa = DevtoolsConnection.open("ws://x", () => socket as unknown as WebSocket);
  socket.onopen?.();
  return { socket, conn: await promessa };
}

describe("DevtoolsConnection", () => {
  it("casa a resposta com o comando pelo id", async () => {
    const { socket, conn } = await conectar();

    const primeira = conn.send("Target.getTargets");
    const segunda = conn.send("Page.enable", {}, "sessao-1");

    expect(socket.ultimoEnviado()).toMatchObject({ id: 2, method: "Page.enable", sessionId: "sessao-1" });

    // Respostas fora de ordem: cada uma vai para o seu pedido.
    socket.receive({ id: 2, result: { ok: true } });
    socket.receive({ id: 1, result: { targetInfos: [] } });

    expect((await segunda).result).toEqual({ ok: true });
    expect((await primeira).result).toEqual({ targetInfos: [] });
  });

  it("entrega eventos a quem se inscreveu, e para ao cancelar", async () => {
    const { socket, conn } = await conectar();
    const recebidos: string[] = [];
    const cancelar = conn.on("Target.attachedToTarget", (m) => recebidos.push(m.params?.sessionId ?? ""));

    socket.receive({ method: "Target.attachedToTarget", params: { sessionId: "s1" } });
    cancelar();
    socket.receive({ method: "Target.attachedToTarget", params: { sessionId: "s2" } });

    expect(recebidos).toEqual(["s1"]);
  });

  it("mensagem estragada não derruba o canal", async () => {
    const { socket, conn } = await conectar();
    const recebidos: string[] = [];
    conn.on("Alguma.coisa", () => recebidos.push("veio"));

    for (const handler of (socket as unknown as { listeners: Set<(e: { data: string }) => void> }).listeners) {
      handler({ data: "{ não é json" });
    }
    socket.receive({ method: "Alguma.coisa" });

    expect(recebidos).toEqual(["veio"]);
  });

  it("fechar desliga o socket", async () => {
    const { socket, conn } = await conectar();
    conn.close();
    expect(socket.closed).toBe(true);
  });
});
