import { describe, expect, it } from "vitest";
import type { OpenTab } from "../../api/uiState";
import { desiredSiteWindows, type SiteWindowsInput } from "./siteWindows";

const tab = (url: string, provider: OpenTab["provider"] = "ultimateguitar"): OpenTab => ({
  url,
  title: url,
  provider,
  lastViewedAt: "2026-09-20T12:00:00Z",
});

const UG = tab("https://tabs.ultimate-guitar.com/a");
const SONGSTERR = tab("https://www.songsterr.com/b", "songsterr");
const CIFRA = tab("https://www.cifraclub.com.br/c", "cifraclub");

const input = (over: Partial<SiteWindowsInput> = {}): SiteWindowsInput => ({
  tabs: [UG, CIFRA],
  loaded: [UG.url, CIFRA.url],
  activeUrl: UG.url,
  isWindowMode: (t) => t.provider === "ultimateguitar" || t.provider === "songsterr",
  onSiteView: true,
  drawerOpen: false,
  modalOpen: false,
  ...over,
});

describe("desiredSiteWindows", () => {
  it("só abas em modo janela entram, e a ativa é a visível", () => {
    expect(desiredSiteWindows(input())).toEqual({
      loaded: [{ id: UG.url, url: UG.url }],
      visible: UG.url,
    });
  });

  it("aba de site embutido não vira janela", () => {
    expect(desiredSiteWindows(input({ tabs: [CIFRA], activeUrl: CIFRA.url }))).toEqual({ loaded: [], visible: "" });
  });

  it("aba descarregada sai das janelas", () => {
    expect(desiredSiteWindows(input({ loaded: [CIFRA.url] })).loaded).toEqual([]);
  });

  it("gaveta, diálogo ou outra página escondem a janela, sem descarregar", () => {
    for (const over of [{ drawerOpen: true }, { modalOpen: true }, { onSiteView: false }]) {
      const state = desiredSiteWindows(input(over));
      expect(state.visible).toBe("");
      expect(state.loaded).toHaveLength(1);
    }
  });

  it("várias abas em modo janela: todas carregadas, uma visível", () => {
    const state = desiredSiteWindows(
      input({ tabs: [UG, SONGSTERR], loaded: [UG.url, SONGSTERR.url], activeUrl: SONGSTERR.url }),
    );
    expect(state.loaded.map((w) => w.id)).toEqual([UG.url, SONGSTERR.url]);
    expect(state.visible).toBe(SONGSTERR.url);
  });

  it("aba ativa que não é de janela não deixa nenhuma visível", () => {
    expect(desiredSiteWindows(input({ activeUrl: CIFRA.url })).visible).toBe("");
  });
});
