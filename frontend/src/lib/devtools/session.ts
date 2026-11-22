// Cliente mínimo do canal DevTools (CDP) que o app abre consigo mesmo.
//
// Antes da Etapa 18 isto estava escrito duas vezes: uma no remendo de cookies
// (Etapa 15) e outra no tema escuro (Etapa 16), cada uma com o seu WebSocket e
// a sua versão de "manda comando, espera a resposta com o mesmo id". Agora é
// uma conexão só, do canal do navegador, por onde passam as duas coisas.

export type DevtoolsMessage = {
  id?: number;
  method?: string;
  sessionId?: string;
  params?: {
    sessionId?: string;
    targetInfo?: { targetId?: string; type?: string; url?: string };
    waitingForDebugger?: boolean;
  };
  result?: {
    sessionId?: string;
    identifier?: string;
    targetInfos?: { targetId: string; type: string; url: string }[];
    // Runtime.evaluate: o valor devolvido pela página (com returnByValue).
    result?: { value?: unknown };
  };
};

type EventHandler = (message: DevtoolsMessage) => void;

export class DevtoolsConnection {
  private socket: WebSocket;
  private nextId = 1;
  private pending = new Map<number, (message: DevtoolsMessage) => void>();
  private handlers = new Map<string, Set<EventHandler>>();

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener("message", this.onMessage);
  }

  // open resolve quando o canal está pronto, ou falha se o navegador recusar.
  static open(wsUrl: string, factory: (url: string) => WebSocket = (url) => new WebSocket(url)) {
    return new Promise<DevtoolsConnection>((resolve, reject) => {
      const socket = factory(wsUrl);
      socket.onopen = () => resolve(new DevtoolsConnection(socket));
      socket.onerror = () => reject(new Error("não foi possível abrir o canal do navegador"));
    });
  }

  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<DevtoolsMessage> {
    if (this.socket.readyState !== WebSocket.OPEN) return Promise.resolve({});
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  // on devolve a função que cancela a inscrição.
  on(method: string, handler: EventHandler): () => void {
    const set = this.handlers.get(method) ?? new Set<EventHandler>();
    set.add(handler);
    this.handlers.set(method, set);
    return () => set.delete(handler);
  }

  close() {
    this.socket.removeEventListener("message", this.onMessage);
    this.pending.clear();
    this.handlers.clear();
    this.socket.close();
  }

  private onMessage = (event: MessageEvent<string>) => {
    let message: DevtoolsMessage;
    try {
      message = JSON.parse(event.data) as DevtoolsMessage;
    } catch {
      return; // mensagem estranha não derruba o canal
    }
    if (message.id !== undefined) {
      const resolve = this.pending.get(message.id);
      if (resolve) {
        this.pending.delete(message.id);
        resolve(message);
      }
      return;
    }
    if (message.method) {
      for (const handler of this.handlers.get(message.method) ?? []) handler(message);
    }
  };
}
