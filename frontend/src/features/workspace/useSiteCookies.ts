import { useEffect, useRef } from "react";
import { useDevtools } from "../../api/webview";
import { cookiePatchSource, isCifraClubUrl, type CifraClubVersion } from "../../lib/sites/cookiePatch";
import { log } from "../../log";

type DevtoolsMessage = { id?: number; result?: { identifier?: string } };

// Canal DevTools da própria tela. O Go entrega o endereço (GET /api/webview);
// aqui a tela instala o script que roda em toda página nova do site.
class CookiePatch {
  private socket: WebSocket | null = null;
  private nextId = 1;
  private installed: string | null = null;

  async open(wsUrl: string): Promise<void> {
    const socket = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve();
      socket.onerror = () => reject(new Error("não foi possível abrir o canal do WebView2"));
    });
    this.socket = socket;
    await this.send("Page.enable");
  }

  async install(version: CifraClubVersion): Promise<void> {
    if (!this.socket) return;
    if (this.installed) {
      await this.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: this.installed });
      this.installed = null;
    }
    const result = await this.send("Page.addScriptToEvaluateOnNewDocument", { source: cookiePatchSource(version) });
    this.installed = result.result?.identifier ?? null;
    log.info("site_cookies.installed", { version, ok: this.installed !== null });
  }

  close() {
    this.socket?.close();
    this.socket = null;
    this.installed = null;
  }

  private send(method: string, params: Record<string, unknown> = {}): Promise<DevtoolsMessage> {
    const socket = this.socket;
    if (!socket) return Promise.resolve({});
    const id = this.nextId++;
    return new Promise((resolve) => {
      const onMessage = (event: MessageEvent<string>) => {
        const message = JSON.parse(event.data) as DevtoolsMessage;
        if (message.id === id) {
          socket.removeEventListener("message", onMessage);
          resolve(message);
        }
      };
      socket.addEventListener("message", onMessage);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
}

// Mantém o remendo instalado e recarrega as abas do Cifra Club quando a
// versão escolhida muda.
export function useSiteCookies(version: CifraClubVersion, reloadSites: (matches: (url: string) => boolean) => void) {
  const devtools = useDevtools();
  const wsUrl = devtools.data?.wsUrl ?? "";
  const patch = useRef<CookiePatch | null>(null);
  const installedVersion = useRef<CifraClubVersion | null>(null);

  useEffect(() => {
    if (!wsUrl) {
      if (devtools.isSuccess) {
        log.warn("site_cookies.unavailable", { reason: "sem canal do WebView2" });
      }
      return;
    }

    let alive = true;
    const instance = new CookiePatch();
    instance
      .open(wsUrl)
      .then(() => {
        if (!alive) return instance.close();
        patch.current = instance;
        installedVersion.current = version;
        return instance.install(version);
      })
      .catch((error: unknown) => {
        log.warn("site_cookies.failed", { message: error instanceof Error ? error.message : String(error) });
      });

    return () => {
      alive = false;
      patch.current = null;
      instance.close();
    };
    // A troca de versão é tratada no efeito abaixo (sem reabrir o canal).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsUrl, devtools.isSuccess]);

  useEffect(() => {
    const instance = patch.current;
    if (!instance || installedVersion.current === version) return;
    installedVersion.current = version;
    void instance.install(version).then(() => reloadSites(isCifraClubUrl));
  }, [version, reloadSites]);
}
