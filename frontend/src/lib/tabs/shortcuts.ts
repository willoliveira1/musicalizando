export type ShortcutContext = {
  key: "escape" | "reload";
  source: "native" | "page"; // app-shortcut vindo do Go, ou keydown da página
  focusInSite: boolean; // document.activeElement é um iframe
  modalOpen: boolean; // há [role="dialog"][aria-modal="true"]
  drawerOpen: boolean;
  fullscreen: boolean; // document.fullscreenElement
  justLeftFullscreen: boolean; // saiu da tela cheia há menos de 500 ms
  windowFullscreen: boolean; // o Go viu a janela em tela cheia (ou saindo dela) na hora da tecla
  onSiteView: boolean; // rota da aba
  hasActiveTab: boolean;
};

export type ShortcutAction = "none" | "closeDrawer" | "exitFullscreen" | "closeTab" | "reloadTab";

export function shortcutAction(ctx: ShortcutContext): ShortcutAction {
  // A tecla chega pelos dois caminhos quando o foco está na página do app;
  // com o foco dentro do site, só o atalho nativo chega. Cada caminho trata
  // só o seu caso, para a tecla nunca agir duas vezes.
  if (ctx.source === "native" && !ctx.focusInSite) return "none";
  if (ctx.source === "page" && ctx.focusInSite) return "none";

  const onSite = ctx.onSiteView && ctx.hasActiveTab;

  if (ctx.key === "reload") {
    return onSite ? "reloadTab" : "none";
  }

  if (ctx.modalOpen) return "none"; // o Mantine fecha a janela de diálogo
  if (ctx.drawerOpen) return "closeDrawer";
  if (ctx.fullscreen) return "exitFullscreen";
  // O WebView2 pode sair da tela cheia sozinho com o mesmo Esc: sem esta
  // proteção, o app fecharia a aba logo em seguida.
  if (ctx.justLeftFullscreen) return "none";
  // Com a tecla física, o aviso do Go pode chegar depois do fim da tela cheia
  // (a janela ainda está se redimensionando); o Go sabe que foi em tela cheia.
  if (ctx.windowFullscreen) return "none";
  return onSite ? "closeTab" : "none";
}

// --- Zoom nos sites (Etapa 24) ---

export type ZoomKey = "zoomIn" | "zoomOut" | "zoomReset";

export type ZoomShortcutContext = {
  key: ZoomKey;
  source: "native" | "page";
  focusInSite: boolean;
  modalOpen: boolean;
  onSiteView: boolean;
  hasActiveTab: boolean;
};

// O zoom vale para o site da aba aberta; fora dela a tecla não faz nada. A
// mesma proteção do Esc vale aqui: com o foco na página do app a tecla chega
// pelos dois caminhos, e só um deles pode agir.
export function zoomShortcutAction(ctx: ZoomShortcutContext): ZoomKey | "none" {
  if (ctx.source === "native" && !ctx.focusInSite) return "none";
  if (ctx.source === "page" && ctx.focusInSite) return "none";
  if (ctx.modalOpen) return "none";
  if (!ctx.onSiteView || !ctx.hasActiveTab) return "none";
  return ctx.key;
}
