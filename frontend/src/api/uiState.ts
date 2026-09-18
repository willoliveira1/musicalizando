import { api } from "./client";
import type { Provider } from "./songs";

export type OpenTab = {
  url: string;
  title: string;
  provider: Provider;
  lastViewedAt: string;
};

export type UiState = {
  sidebarCollapsed: boolean;
  tabs: OpenTab[];
  activeUrl: string;
};

export const emptyUiState: UiState = { sidebarCollapsed: false, tabs: [], activeUrl: "" };

export function fetchUiState() {
  return api.get<UiState>("/ui-state");
}

export function saveUiState(state: UiState) {
  return api.put<UiState>("/ui-state", state);
}
