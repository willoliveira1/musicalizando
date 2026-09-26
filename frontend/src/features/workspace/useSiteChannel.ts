import { useEffect, useRef } from "react";
import { useDevtools } from "../../api/webview";
import { DevtoolsConnection } from "../../lib/devtools/session";
import { cookiePatchSource, isCifraClubUrl, type CifraClubVersion } from "../../lib/sites/cookiePatch";
import { darkOverlaySource } from "../../lib/sites/darkOverlay";
import { emulatedMediaParams, isAppTarget, isPageTarget, type DarkTheme } from "../../lib/sites/darkTheme";
import { log } from "../../log";

// Uma sessão anexada: a tela do app (que cobre os iframes das abas) ou a
// janela colada de um site que proíbe ser embutido.
type Session = {
  sessionId: string;
  url: string;
  cookies?: string; // identificador do script de cookies instalado
  overlay?: string; // identificador do script que escurece
};

export type ChannelState = { version: CifraClubVersion; theme: DarkTheme };

// O canal DevTools do navegador, um só, por onde passam as duas coisas que o
// app precisa fazer dentro dos sites: o remendo de cookies (Etapa 15) e o tema
// escuro (Etapas 16 e 17). Até a Etapa 18 eram dois canais e duas cópias do
// mesmo encanamento.
class SiteChannel {
  private conn: DevtoolsConnection | null = null;
  private sessions = new Map<string, Session>();
  private state: ChannelState;

  constructor(state: ChannelState) {
    this.state = state;
  }

  async open(browserWsUrl: string): Promise<void> {
    const conn = await DevtoolsConnection.open(browserWsUrl);
    this.conn = conn;

    // Alvo novo (a janela colada nasce ao abrir o link) espera antes de
    // carregar: assim os scripts já valem na primeira carga da página.
    conn.on("Target.attachedToTarget", (message) => {
      const { sessionId, targetInfo, waitingForDebugger } = message.params ?? {};
      if (!sessionId || !targetInfo?.targetId) return;
      if (!isPageTarget(targetInfo)) {
        if (waitingForDebugger) void conn.send("Runtime.runIfWaitingForDebugger", {}, sessionId);
        return;
      }
      const session: Session = { sessionId, url: targetInfo.url ?? "" };
      this.sessions.set(targetInfo.targetId, session);
      void this.applyTo(session).finally(() => {
        if (waitingForDebugger) void conn.send("Runtime.runIfWaitingForDebugger", {}, sessionId);
      });
    });

    conn.on("Target.detachedFromTarget", (message) => {
      const sessionId = message.params?.sessionId;
      for (const [targetId, session] of this.sessions) {
        if (session.sessionId === sessionId) this.sessions.delete(targetId);
      }
    });

    await conn.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });

    const alvos = await conn.send("Target.getTargets");
    for (const info of alvos.result?.targetInfos ?? []) {
      if (isPageTarget(info) && !this.sessions.has(info.targetId)) {
        await this.attach(info.targetId, info.url);
      }
    }
    this.logInstalado();
  }

  // update troca o que estiver diferente e diz o que precisa recarregar (o
  // site só decide cookies e tema quando a página carrega).
  async update(next: ChannelState): Promise<{ versionChanged: boolean; themeChanged: boolean }> {
    const versionChanged = next.version !== this.state.version;
    const themeChanged = next.theme !== this.state.theme;
    this.state = next;
    if (!versionChanged && !themeChanged) return { versionChanged, themeChanged };

    for (const session of this.sessions.values()) {
      await this.applyTo(session);
      // A tela do app nunca recarrega (o app inteiro piscaria); as abas
      // embutidas ficam com quem chamou.
      if (themeChanged && !isAppTarget(session.url)) {
        await this.conn?.send("Page.reload", {}, session.sessionId);
      }
    }
    this.logInstalado();
    return { versionChanged, themeChanged };
  }

  close() {
    this.conn?.close();
    this.conn = null;
    this.sessions.clear();
  }

  private async attach(targetId: string, url: string): Promise<void> {
    const anexo = await this.conn?.send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = anexo?.result?.sessionId;
    if (!sessionId) return;
    const session: Session = { sessionId, url };
    this.sessions.set(targetId, session);
    await this.applyTo(session);
  }

  private async applyTo(session: Session): Promise<void> {
    const conn = this.conn;
    if (!conn) return;
    // Sem Page.enable a sessão não aceita instalar script na página nova.
    await conn.send("Page.enable", {}, session.sessionId);

    session.cookies = await this.reinstall(session, session.cookies, cookiePatchSource(this.state.version));
    await conn.send("Emulation.setEmulatedMedia", emulatedMediaParams(this.state.theme), session.sessionId);
    session.overlay = await this.reinstall(
      session,
      session.overlay,
      this.state.theme === "on" ? darkOverlaySource() : null,
    );
  }

  // reinstall tira o script anterior e instala o novo (null = só tirar).
  private async reinstall(session: Session, current: string | undefined, source: string | null) {
    const conn = this.conn;
    if (!conn) return undefined;
    if (current) {
      await conn.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: current }, session.sessionId);
    }
    if (source === null) return undefined;
    const instalado = await conn.send("Page.addScriptToEvaluateOnNewDocument", { source }, session.sessionId);
    return instalado.result?.identifier;
  }

  private logInstalado() {
    const alvos = this.sessions.size;
    const semScript = [...this.sessions.values()].filter((s) => !s.cookies).length;
    log.info("site_cookies.installed", { version: this.state.version, ok: semScript === 0, targets: alvos });
    log.info("site_theme.applied", { theme: this.state.theme, targets: alvos, overlay: this.state.theme === "on" });
  }
}

// Mantém o remendo de cookies e o tema escuro valendo nos sites, e recarrega o
// que precisa quando a escolha muda.
export function useSiteChannel(state: ChannelState, reloadSites: (matches: (url: string) => boolean) => void) {
  const devtools = useDevtools();
  const browserWsUrl = devtools.data?.browserWsUrl ?? "";
  const channel = useRef<SiteChannel | null>(null);
  const applied = useRef<ChannelState | null>(null);

  useEffect(() => {
    if (!browserWsUrl) {
      if (devtools.isSuccess) {
        // Navegador comum dos testes de interface: a tela funciona igual, só
        // sem cookies nos sites e sem tema escuro.
        log.warn("site_cookies.unavailable", { reason: "sem canal do navegador" });
        log.warn("site_theme.unavailable", { reason: "sem canal do navegador" });
      }
      return;
    }

    let alive = true;
    const instance = new SiteChannel(state);
    instance
      .open(browserWsUrl)
      .then(() => {
        if (!alive) return instance.close();
        channel.current = instance;
        applied.current = state;
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        log.warn("site_cookies.failed", { message });
        log.warn("site_theme.failed", { message });
      });

    return () => {
      alive = false;
      channel.current = null;
      instance.close();
    };
    // As trocas são tratadas no efeito abaixo (sem reabrir o canal).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browserWsUrl, devtools.isSuccess]);

  useEffect(() => {
    const instance = channel.current;
    if (!instance) return;
    const anterior = applied.current;
    if (anterior && anterior.version === state.version && anterior.theme === state.theme) return;
    applied.current = state;
    void instance.update(state).then(({ versionChanged, themeChanged }) => {
      if (themeChanged) reloadSites(() => true);
      else if (versionChanged) reloadSites(isCifraClubUrl);
    });
  }, [state, reloadSites]);
}
