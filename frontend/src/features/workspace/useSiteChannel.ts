import { useEffect, useRef } from "react";
import { useDevtools } from "../../api/webview";
import { DevtoolsConnection } from "../../lib/devtools/session";
import { cookiePatchSource, isCifraClubUrl, type CifraClubVersion } from "../../lib/sites/cookiePatch";
import { darkOverlaySource } from "../../lib/sites/darkOverlay";
import { needsMetricsOverride, patchesFor } from "../../lib/sites/patches";
import { emulatedMediaParams, isAppTarget, isPageTarget, type DarkTheme } from "../../lib/sites/darkTheme";
import { isSongsterrUrl, songsterrPatchSource } from "../../lib/sites/songsterrPatch";
import { clickEvents, isClickPoint, pendingClickExpression } from "../../lib/sites/trustedClick";
import { zoomFor, type SiteZoomMap } from "../../lib/sites/zoom";
import { log } from "../../log";

// Uma sessão anexada: a tela do app (que cobre os iframes das abas) ou a
// janela colada de um site que proíbe ser embutido.
// Um script instalado na página: o identificador que o navegador deu e o
// texto que foi instalado. Guardar o texto é o que permite saber que nada
// mudou e não mexer à toa (ver reinstall).
type Installed = { id: string; source: string };

type Session = {
  sessionId: string;
  url: string;
  cookies?: Installed; // remendo de cookies do Cifra Club
  overlay?: Installed; // escurecer por cima
  songsterr?: Installed; // dispensar os popups do Songsterr
  // Vigia do clique de verdade: só existe na janela do Songsterr.
  clickTimer?: ReturnType<typeof setInterval>;
};

// De quanto em quanto tempo o app olha se o remendo marcou algo para clicar.
const CLICK_POLL_MS = 400;

export type ChannelState = {
  version: CifraClubVersion;
  theme: DarkTheme;
  // Zoom por domínio (Etapa 24): usado nas janelas coladas, onde não há um
  // iframe nosso para receber o zoom.
  zoom: SiteZoomMap;
};

// O canal DevTools do navegador, um só, por onde passam as duas coisas que o
// app precisa fazer dentro dos sites: o remendo de cookies (Etapa 15) e o tema
// escuro (Etapas 16 e 17). Até a Etapa 18 eram dois canais e duas cópias do
// mesmo encanamento.
class SiteChannel {
  private conn: DevtoolsConnection | null = null;
  private sessions = new Map<string, Session>();
  private state: ChannelState;
  // A janela colada acompanha o tamanho da área da aba; quando a área muda, a
  // conta do zoom muda junto.
  private areaObserver: ResizeObserver | null = null;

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

    // O alvo é anexado antes de navegar, então a URL chega vazia e só depois
    // aparece. Sem acompanhar isto, o app não sabe de que site é a janela — e
    // o zoom por site caía sempre em 100% (achado na Etapa 24).
    conn.on("Target.targetInfoChanged", (message) => {
      const info = message.params?.targetInfo;
      if (!info?.targetId) return;
      const session = this.sessions.get(info.targetId);
      if (!session || !info.url || session.url === info.url) return;
      session.url = info.url;
      // Agora dá para saber que site é: os remendos que não servem para ele
      // saem (Etapa 27), e o zoom passa a ser o do domínio certo (Etapa 24).
      void this.applyTo(session);
    });

    conn.on("Target.detachedFromTarget", (message) => {
      const sessionId = message.params?.sessionId;
      for (const [targetId, session] of this.sessions) {
        if (session.sessionId === sessionId) {
          this.stopWatchingClicks(session);
          this.sessions.delete(targetId);
        }
      }
    });

    await conn.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    // Sem descobrir alvos, o aviso de que a URL mudou não chega.
    await conn.send("Target.setDiscoverTargets", { discover: true });

    const alvos = await conn.send("Target.getTargets");
    for (const info of alvos.result?.targetInfos ?? []) {
      if (isPageTarget(info) && !this.sessions.has(info.targetId)) {
        await this.attach(info.targetId, info.url);
      }
    }
    this.watchArea();
    this.logInstalado();
  }

  private watchArea() {
    const elemento = document.querySelector("[data-site-area]");
    if (!elemento || typeof ResizeObserver === "undefined") return;
    this.areaObserver = new ResizeObserver(() => void this.applyZoomToWindows());
    this.areaObserver.observe(elemento);
  }

  // update troca o que estiver diferente e diz o que precisa recarregar (o
  // site só decide cookies e tema quando a página carrega).
  async update(next: ChannelState): Promise<{ versionChanged: boolean; themeChanged: boolean }> {
    const versionChanged = next.version !== this.state.version;
    const themeChanged = next.theme !== this.state.theme;
    const zoomChanged = JSON.stringify(next.zoom) !== JSON.stringify(this.state.zoom);
    this.state = next;

    if (zoomChanged) await this.applyZoomToWindows();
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
    this.areaObserver?.disconnect();
    this.areaObserver = null;
    for (const session of this.sessions.values()) this.stopWatchingClicks(session);
    this.conn?.close();
    this.conn = null;
    this.sessions.clear();
  }

  // O Songsterr deixou de responder ao clique que o remendo dava de dentro da
  // página: ele agora só marca o link, e o clique de verdade sai daqui, pelo
  // canal DevTools (Etapa 29). Só a janela do Songsterr é vigiada — nenhum
  // outro site recebe clique do app.
  private watchClicks(session: Session) {
    if (session.clickTimer || !isSongsterrUrl(session.url)) return;
    session.clickTimer = setInterval(() => void this.clickPending(session), CLICK_POLL_MS);
  }

  private stopWatchingClicks(session: Session) {
    if (!session.clickTimer) return;
    clearInterval(session.clickTimer);
    session.clickTimer = undefined;
  }

  private async clickPending(session: Session) {
    const conn = this.conn;
    if (!conn) return;

    const resposta = await conn
      .send("Runtime.evaluate", { expression: pendingClickExpression(), returnByValue: true }, session.sessionId)
      .catch(() => null);
    const ponto = resposta?.result?.result?.value;
    if (!isClickPoint(ponto)) return;

    for (const evento of clickEvents(ponto)) {
      await conn.send("Input.dispatchMouseEvent", evento, session.sessionId);
    }
    log.info("site.clique_de_verdade", { url: session.url, x: Math.round(ponto.x), y: Math.round(ponto.y) });
  }

  private async attach(targetId: string, url: string): Promise<void> {
    const anexo = await this.conn?.send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = anexo?.result?.sessionId;
    if (!sessionId) return;
    const session: Session = { sessionId, url };
    this.sessions.set(targetId, session);
    await this.applyTo(session);
  }

  // A área da aba, em pixels da tela do app: é o tamanho que a janela colada
  // tem, e a conta do zoom sai dele.
  private area(): { width: number; height: number } | null {
    const elemento = document.querySelector("[data-site-area]");
    if (!elemento) return null;
    const rect = elemento.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    return { width: rect.width, height: rect.height };
  }

  // Zoom da janela colada: o site não está num iframe nosso, então o jeito é
  // dizer ao navegador que a janela tem outro tamanho e outra escala. Medido
  // no app de verdade: com 1,4 o viewport vai de 1029 para 731, ou seja, a
  // página reflui de verdade (Etapa 24).
  async applyZoomToWindows(): Promise<void> {
    const conn = this.conn;
    const area = this.area();
    // Só as janelas coladas, e só depois de se saber que site é cada uma: sem
    // a URL não há zoom que valha, e mandar emulação para um alvo que ainda
    // não navegou é mexer na tela do app sem querer (ela também nasce sem URL).
    const janelas = [...this.sessions.values()].filter((s) => /^https?:\/\//i.test(s.url) && !isAppTarget(s.url));
    if (!conn || !area) return;

    for (const session of janelas) {
      const zoom = zoomFor(this.state.zoom, session.url);
      // Em 100% a janela fica com as medidas de verdade (Etapa 27): emular à
      // toa desencontra window.outerWidth e o devicePixelRatio do tamanho real
      // e atrapalha quem verifica se há uma pessoa do outro lado.
      if (!needsMetricsOverride(zoom)) {
        await conn.send("Emulation.clearDeviceMetricsOverride", {}, session.sessionId);
        log.info("site.zoom_applied", { url: session.url, zoom, emulado: false });
        continue;
      }
      await conn.send(
        "Emulation.setDeviceMetricsOverride",
        {
          width: Math.max(1, Math.round(area.width / zoom)),
          height: Math.max(1, Math.round(area.height / zoom)),
          deviceScaleFactor: zoom,
          mobile: false,
        },
        session.sessionId,
      );
      log.info("site.zoom_applied", { url: session.url, zoom, emulado: true });
    }
  }

  private async applyTo(session: Session): Promise<void> {
    const conn = this.conn;
    if (!conn) return;
    // Sem Page.enable a sessão não aceita instalar script na página nova.
    await conn.send("Page.enable", {}, session.sessionId);

    // Cada remendo só entra na página que ele atende (Etapa 27). Antes os três
    // entravam em toda página, e num site que verifica se há uma pessoa do
    // outro lado isso é interferência que não traz nada em troca.
    const remendos = patchesFor(session.url, this.state.theme);

    session.cookies = await this.reinstall(
      session,
      session.cookies,
      remendos.cookies ? cookiePatchSource(this.state.version) : null,
    );
    await conn.send("Emulation.setEmulatedMedia", emulatedMediaParams(this.state.theme), session.sessionId);
    session.overlay = await this.reinstall(session, session.overlay, remendos.overlay ? darkOverlaySource() : null);
    session.songsterr = await this.reinstall(
      session,
      session.songsterr,
      remendos.songsterr ? songsterrPatchSource() : null,
    );
    this.watchClicks(session);
    await this.applyZoomToWindows();
  }

  // reinstall tira o script anterior e instala o novo (null = só tirar).
  //
  // Quando o que está instalado já é exatamente o que deveria estar, não mexe:
  // tirar e pôr de volta na hora errada deixa a página nascer sem o script. Foi
  // o que aconteceu quando a reavaliação passou a rodar também ao descobrir a
  // URL da janela (Etapa 27) — o remendo do Songsterr parou de agir, porque a
  // troca caía no meio da primeira carga da página.
  private async reinstall(
    session: Session,
    current: Installed | undefined,
    source: string | null,
  ): Promise<Installed | undefined> {
    const conn = this.conn;
    if (!conn) return current;
    if ((current?.source ?? null) === source) return current;

    if (current) {
      await conn.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: current.id }, session.sessionId);
    }
    if (source === null) return undefined;
    const instalado = await conn.send("Page.addScriptToEvaluateOnNewDocument", { source }, session.sessionId);
    const id = instalado.result?.identifier;
    return id ? { id, source } : undefined;
  }

  private logInstalado() {
    const alvos = this.sessions.size;
    const semScript = [...this.sessions.values()].filter((s) => !s.cookies).length;
    log.info("site_cookies.installed", {
      version: this.state.version,
      ok: semScript === 0,
      targets: alvos,
    });
    log.info("site_theme.applied", {
      theme: this.state.theme,
      targets: alvos,
      overlay: this.state.theme === "on",
    });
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
        log.warn("site_cookies.unavailable", {
          reason: "sem canal do navegador",
        });
        log.warn("site_theme.unavailable", {
          reason: "sem canal do navegador",
        });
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
    if (
      anterior &&
      anterior.version === state.version &&
      anterior.theme === state.theme &&
      anterior.zoom === state.zoom
    ) {
      return;
    }
    applied.current = state;
    void instance.update(state).then(({ versionChanged, themeChanged }) => {
      if (themeChanged) reloadSites(() => true);
      else if (versionChanged) reloadSites(isCifraClubUrl);
    });
  }, [state, reloadSites]);
}
