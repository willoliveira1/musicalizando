import { useEffect, useRef } from "react";
import { useDevtools } from "../../api/webview";
import { darkOverlaySource } from "../../lib/sites/darkOverlay";
import { emulatedMediaParams, isAppTarget, isPageTarget, type DarkTheme } from "../../lib/sites/darkTheme";
import { log } from "../../log";

type Message = {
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
  };
};

// overlay: identificador do script de escurecer, quando instalado.
type Session = { sessionId: string; url: string; overlay?: string };

// Canal do próprio navegador (GET /api/webview → browserWsUrl). Por ele a tela
// alcança todos os alvos: ela mesma (e com isso os iframes das abas) e as
// janelas coladas dos sites que proíbem ser embutidos.
class SiteTheme {
  private socket: WebSocket | null = null;
  private nextId = 1;
  private theme: DarkTheme = "off";
  // targetId → sessão anexada.
  private sessions = new Map<string, Session>();

  async open(browserWsUrl: string, theme: DarkTheme): Promise<void> {
    const socket = new WebSocket(browserWsUrl);
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve();
      socket.onerror = () => reject(new Error("não foi possível abrir o canal do navegador"));
    });
    this.socket = socket;
    this.theme = theme;
    socket.addEventListener("message", this.onMessage);

    // Alvo novo (a janela colada nasce quando o link é aberto) espera antes de
    // carregar: assim o tema já vale na primeira carga da página.
    await this.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });

    const alvos = await this.send("Target.getTargets");
    for (const info of alvos.result?.targetInfos ?? []) {
      if (isPageTarget(info) && !this.sessions.has(info.targetId)) {
        await this.attach(info.targetId, info.url);
      }
    }
    log.info("site_theme.applied", { theme, targets: this.sessions.size, overlay: theme === "on" });
  }

  // apply troca o tema nos alvos já anexados. Devolve quantos alvos receberam.
  async apply(theme: DarkTheme): Promise<number> {
    this.theme = theme;
    for (const session of this.sessions.values()) {
      await this.applyTo(session);
      // O site só decide o tema ao carregar. A tela do app nunca recarrega
      // (o app inteiro piscaria); as abas embutidas ficam com quem chamou.
      if (!isAppTarget(session.url)) {
        await this.send("Page.reload", {}, session.sessionId);
      }
    }
    log.info("site_theme.applied", { theme, targets: this.sessions.size, overlay: theme === "on" });
    return this.sessions.size;
  }

  close() {
    this.socket?.removeEventListener("message", this.onMessage);
    this.socket?.close();
    this.socket = null;
    this.sessions.clear();
  }

  private async attach(targetId: string, url: string): Promise<void> {
    const anexo = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = anexo.result?.sessionId;
    if (!sessionId) return;
    const session: Session = { sessionId, url };
    this.sessions.set(targetId, session);
    await this.applyTo(session);
  }

  // applyTo deixa a sessão com o tema atual: a emulação (para quem tem tema
  // escuro próprio) e o script que escurece por cima (para quem não tem).
  private async applyTo(session: Session): Promise<void> {
    await this.emulate(session.sessionId);
    await this.overlay(session);
  }

  private emulate(sessionId: string): Promise<Message> {
    return this.send("Emulation.setEmulatedMedia", emulatedMediaParams(this.theme), sessionId);
  }

  // O script decide dentro da página: só escurece o que continuou claro.
  private async overlay(session: Session): Promise<void> {
    // Sem Page.enable a sessão não aceita instalar script na página nova.
    await this.send("Page.enable", {}, session.sessionId);
    if (session.overlay) {
      await this.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: session.overlay }, session.sessionId);
      session.overlay = undefined;
    }
    if (this.theme !== "on") return;
    const instalado = await this.send(
      "Page.addScriptToEvaluateOnNewDocument",
      { source: darkOverlaySource() },
      session.sessionId,
    );
    session.overlay = instalado.result?.identifier;
    if (!session.overlay) {
      log.warn("site_theme.overlay_failed", { url: session.url, resposta: JSON.stringify(instalado).slice(0, 200) });
    }
  }

  // Alvos que nasceram depois: aplicar o tema e liberar a carga.
  private onMessage = (event: MessageEvent<string>) => {
    const message = JSON.parse(event.data) as Message;
    if (message.method === "Target.attachedToTarget") {
      const { sessionId, targetInfo, waitingForDebugger } = message.params ?? {};
      if (!sessionId || !targetInfo?.targetId) return;
      if (isPageTarget(targetInfo)) {
        const session: Session = { sessionId, url: targetInfo.url ?? "" };
        this.sessions.set(targetInfo.targetId, session);
        // O alvo novo espera pelo tema antes de carregar (waitForDebuggerOnStart),
        // então o script já pega a primeira carga da página.
        void this.applyTo(session).finally(() => {
          if (waitingForDebugger) void this.send("Runtime.runIfWaitingForDebugger", {}, sessionId);
        });
        return;
      }
      // Não é página: soltar na hora, senão o alvo fica parado.
      if (waitingForDebugger) void this.send("Runtime.runIfWaitingForDebugger", {}, sessionId);
      return;
    }
    if (message.method === "Target.detachedFromTarget") {
      const sessionId = message.params?.sessionId;
      for (const [targetId, session] of this.sessions) {
        if (session.sessionId === sessionId) this.sessions.delete(targetId);
      }
    }
  };

  private send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<Message> {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return Promise.resolve({});
    const id = this.nextId++;
    return new Promise((resolve) => {
      const onMessage = (event: MessageEvent<string>) => {
        const message = JSON.parse(event.data) as Message;
        if (message.id === id) {
          socket.removeEventListener("message", onMessage);
          resolve(message);
        }
      };
      socket.addEventListener("message", onMessage);
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
}

// Mantém o tema escolhido aplicado nos sites e recarrega as abas embutidas
// quando a escolha muda (o site só decide o tema ao carregar).
export function useSiteTheme(theme: DarkTheme, reloadSites: (matches: (url: string) => boolean) => void) {
  const devtools = useDevtools();
  const browserWsUrl = devtools.data?.browserWsUrl ?? "";
  const channel = useRef<SiteTheme | null>(null);
  const appliedTheme = useRef<DarkTheme | null>(null);

  useEffect(() => {
    if (!browserWsUrl) {
      if (devtools.isSuccess) {
        log.warn("site_theme.unavailable", { reason: "sem canal do navegador" });
      }
      return;
    }

    let alive = true;
    const instance = new SiteTheme();
    instance
      .open(browserWsUrl, theme)
      .then(() => {
        if (!alive) return instance.close();
        channel.current = instance;
        appliedTheme.current = theme;
      })
      .catch((error: unknown) => {
        log.warn("site_theme.failed", { message: error instanceof Error ? error.message : String(error) });
      });

    return () => {
      alive = false;
      channel.current = null;
      instance.close();
    };
    // A troca de tema é tratada no efeito abaixo (sem reabrir o canal).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browserWsUrl, devtools.isSuccess]);

  useEffect(() => {
    const instance = channel.current;
    if (!instance || appliedTheme.current === theme) return;
    appliedTheme.current = theme;
    void instance.apply(theme).then(() => reloadSites(() => true));
  }, [theme, reloadSites]);
}
