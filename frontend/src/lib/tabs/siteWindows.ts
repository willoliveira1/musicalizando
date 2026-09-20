import type { OpenTab } from "../../api/uiState";

export type SiteWindowItem = { id: string; url: string };
export type SiteWindowsState = { loaded: SiteWindowItem[]; visible: string };

export type SiteWindowsInput = {
  tabs: OpenTab[];
  loaded: string[]; // urls das abas carregadas nesta sessão
  activeUrl: string;
  isWindowMode: (tab: OpenTab) => boolean;
  onSiteView: boolean;
  drawerOpen: boolean;
  modalOpen: boolean;
};

// Quais janelas de site devem existir e qual delas aparece. A janela cobre
// tudo o que o app desenha, então ela some com a gaveta, com uma janela de
// diálogo e fora da página das abas.
export function desiredSiteWindows(input: SiteWindowsInput): SiteWindowsState {
  const windows = input.tabs.filter((tab) => input.isWindowMode(tab) && input.loaded.includes(tab.url));
  const loaded = windows.map((tab) => ({ id: tab.url, url: tab.url }));

  const canShow = input.onSiteView && !input.drawerOpen && !input.modalOpen;
  const active = windows.find((tab) => tab.url === input.activeUrl);

  return { loaded, visible: canShow && active ? active.url : "" };
}
