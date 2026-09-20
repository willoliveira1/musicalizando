import type { SiteWindowsState } from "../lib/tabs/siteWindows";
import { api } from "./client";

export type SiteArea = { x: number; y: number; width: number; height: number; scale: number };

// Manda o estado desejado das janelas dos sites que bloqueiam ser embutidos.
export function syncSiteWindows(state: SiteWindowsState, area: SiteArea) {
  return api.put<void>("/site-windows", { ...state, area });
}
