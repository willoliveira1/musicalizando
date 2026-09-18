import type { Provider } from "../../api/songs";
import type { OpenTab, UiState } from "../../api/uiState";

export type TabLimitsValue = { maxOpen: number | null; maxLoaded: number };

export const defaultTabLimits: TabLimitsValue = { maxOpen: 10, maxLoaded: 5 };

type NewTab = { url: string; title: string; provider: Provider };

const byLastViewed = (a: OpenTab, b: OpenTab) => a.lastViewedAt.localeCompare(b.lastViewedAt);

// Abre ou só ativa (sem duplicar). A aba nova entra no fim da barra e fica
// ativa; se passar de maxOpen, fecha a visualizada há mais tempo (nunca a ativa).
export function openTab(state: UiState, tab: NewTab, limits: TabLimitsValue, now: string): UiState {
  if (state.tabs.some((t) => t.url === tab.url)) {
    return activateTab(state, tab.url, now);
  }
  const next: UiState = {
    ...state,
    tabs: [...state.tabs, { ...tab, lastViewedAt: now }],
    activeUrl: tab.url,
  };
  return enforceOpenLimit(next, limits.maxOpen);
}

export function activateTab(state: UiState, url: string, now: string): UiState {
  if (!state.tabs.some((t) => t.url === url)) return state;
  return {
    ...state,
    activeUrl: url,
    tabs: state.tabs.map((t) => (t.url === url ? { ...t, lastViewedAt: now } : t)),
  };
}

// Se a aba fechada era a ativa, ativa a vizinha da direita; sem ela, a da
// esquerda; sem nenhuma, fica sem aba ativa (como no Chrome).
export function closeTab(state: UiState, url: string): UiState {
  const index = state.tabs.findIndex((t) => t.url === url);
  if (index < 0) return state;

  const tabs = state.tabs.filter((_, i) => i !== index);
  const activeUrl = state.activeUrl === url ? (tabs[index]?.url ?? tabs[index - 1]?.url ?? "") : state.activeUrl;
  return { ...state, tabs, activeUrl };
}

// Fecha as visualizadas há mais tempo até caber no limite (nunca a ativa).
// Devolve o mesmo objeto quando não há nada a fechar.
export function enforceOpenLimit(state: UiState, maxOpen: number | null): UiState {
  if (maxOpen === null || state.tabs.length <= maxOpen) return state;

  const removable = state.tabs.filter((t) => t.url !== state.activeUrl).sort(byLastViewed);
  const drop = new Set(removable.slice(0, state.tabs.length - maxOpen).map((t) => t.url));
  return { ...state, tabs: state.tabs.filter((t) => !drop.has(t.url)) };
}

// Abas carregadas (com iframe) nesta sessão. A ativa sempre entra; abas
// fechadas saem; acima de maxLoaded sai a visualizada há mais tempo (nunca a
// ativa). Devolve o mesmo array quando nada muda.
export function nextLoaded(loaded: string[], state: UiState, maxLoaded: number): string[] {
  const open = new Set(state.tabs.map((t) => t.url));
  let result = loaded.filter((url) => open.has(url));
  if (state.activeUrl && open.has(state.activeUrl) && !result.includes(state.activeUrl)) {
    result = [...result, state.activeUrl];
  }

  if (result.length > maxLoaded) {
    const lastViewed = new Map(state.tabs.map((t) => [t.url, t.lastViewedAt]));
    const removable = result
      .filter((url) => url !== state.activeUrl)
      .sort((a, b) => (lastViewed.get(a) ?? "").localeCompare(lastViewed.get(b) ?? ""));
    const drop = new Set(removable.slice(0, result.length - maxLoaded));
    result = result.filter((url) => !drop.has(url));
  }

  const unchanged = result.length === loaded.length && result.every((url, i) => url === loaded[i]);
  return unchanged ? loaded : result;
}
