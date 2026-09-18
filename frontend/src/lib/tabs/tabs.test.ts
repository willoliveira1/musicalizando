import { describe, expect, it } from "vitest";
import type { OpenTab, UiState } from "../../api/uiState";
import { activateTab, closeTab, enforceOpenLimit, nextLoaded, openTab, type TabLimitsValue } from "./tabs";

const tab = (name: string, lastViewedAt: string): OpenTab => ({
  url: `https://site.com/${name}`,
  title: name,
  provider: "other",
  lastViewedAt,
});

const state = (tabs: OpenTab[], active: string): UiState => ({
  sidebarCollapsed: false,
  tabs,
  activeUrl: active ? `https://site.com/${active}` : "",
});

const urls = (s: UiState) => s.tabs.map((t) => t.title);
const noLimit: TabLimitsValue = { maxOpen: null, maxLoaded: 5 };

describe("openTab", () => {
  it("aba nova entra no fim, fica ativa e registra quando foi vista", () => {
    const before = state([tab("a", "2026-01-01T10:00:00Z")], "a");
    const after = openTab(before, { url: "https://site.com/b", title: "b", provider: "other" }, noLimit, "2026-01-01T11:00:00Z");

    expect(urls(after)).toEqual(["a", "b"]);
    expect(after.activeUrl).toBe("https://site.com/b");
    expect(after.tabs[1].lastViewedAt).toBe("2026-01-01T11:00:00Z");
    expect(before.tabs).toHaveLength(1);
  });

  it("URL já aberta só é ativada, sem duplicar", () => {
    const before = state([tab("a", "2026-01-01T10:00:00Z"), tab("b", "2026-01-01T10:05:00Z")], "b");
    const after = openTab(before, { url: "https://site.com/a", title: "a", provider: "other" }, noLimit, "2026-01-01T12:00:00Z");

    expect(urls(after)).toEqual(["a", "b"]);
    expect(after.activeUrl).toBe("https://site.com/a");
    expect(after.tabs[0].lastViewedAt).toBe("2026-01-01T12:00:00Z");
  });

  it("passar de maxOpen fecha a visualizada há mais tempo", () => {
    const before = state([tab("a", "2026-01-01T10:00:00Z"), tab("b", "2026-01-01T09:00:00Z")], "a");
    const after = openTab(before, { url: "https://site.com/c", title: "c", provider: "other" }, { maxOpen: 2, maxLoaded: 2 }, "2026-01-01T11:00:00Z");

    expect(urls(after)).toEqual(["a", "c"]);
  });

  it("maxOpen null nunca fecha", () => {
    let s = state([], "");
    for (let i = 0; i < 30; i++) {
      s = openTab(s, { url: `https://site.com/${i}`, title: `${i}`, provider: "other" }, noLimit, `2026-01-01T10:${String(i).padStart(2, "0")}:00Z`);
    }
    expect(s.tabs).toHaveLength(30);
  });
});

describe("activateTab", () => {
  it("ativa e atualiza lastViewedAt", () => {
    const after = activateTab(state([tab("a", "2026-01-01T10:00:00Z")], ""), "https://site.com/a", "2026-01-02T00:00:00Z");
    expect(after.activeUrl).toBe("https://site.com/a");
    expect(after.tabs[0].lastViewedAt).toBe("2026-01-02T00:00:00Z");
  });

  it("URL que não está aberta não muda nada", () => {
    const before = state([tab("a", "2026-01-01T10:00:00Z")], "a");
    expect(activateTab(before, "https://site.com/x", "2026-01-02T00:00:00Z")).toBe(before);
  });
});

describe("closeTab", () => {
  const three = [tab("a", "2026-01-01T10:00:00Z"), tab("b", "2026-01-01T10:00:00Z"), tab("c", "2026-01-01T10:00:00Z")];

  it("fechar a ativa ativa a vizinha da direita", () => {
    const after = closeTab(state(three, "b"), "https://site.com/b");
    expect(urls(after)).toEqual(["a", "c"]);
    expect(after.activeUrl).toBe("https://site.com/c");
  });

  it("fechar a última da barra ativa a da esquerda", () => {
    expect(closeTab(state(three, "c"), "https://site.com/c").activeUrl).toBe("https://site.com/b");
  });

  it("fechar a única deixa sem aba ativa", () => {
    const after = closeTab(state([tab("a", "2026-01-01T10:00:00Z")], "a"), "https://site.com/a");
    expect(after.tabs).toEqual([]);
    expect(after.activeUrl).toBe("");
  });

  it("fechar outra aba mantém a ativa", () => {
    expect(closeTab(state(three, "a"), "https://site.com/c").activeUrl).toBe("https://site.com/a");
  });
});

describe("enforceOpenLimit", () => {
  it("com limite menor, fecha as visualizadas há mais tempo e nunca a ativa", () => {
    const tabs = [
      tab("a", "2026-01-01T08:00:00Z"),
      tab("b", "2026-01-01T09:00:00Z"),
      tab("c", "2026-01-01T10:00:00Z"),
      tab("d", "2026-01-01T11:00:00Z"),
    ];
    expect(urls(enforceOpenLimit(state(tabs, "a"), 2))).toEqual(["a", "d"]);
  });

  it("dentro do limite devolve o mesmo estado", () => {
    const s = state([tab("a", "2026-01-01T08:00:00Z")], "a");
    expect(enforceOpenLimit(s, 3)).toBe(s);
    expect(enforceOpenLimit(s, null)).toBe(s);
  });
});

describe("nextLoaded", () => {
  const tabs = [
    tab("a", "2026-01-01T08:00:00Z"),
    tab("b", "2026-01-01T09:00:00Z"),
    tab("c", "2026-01-01T10:00:00Z"),
  ];
  const u = (name: string) => `https://site.com/${name}`;

  it("a aba ativa entra", () => {
    expect(nextLoaded([u("a")], state(tabs, "c"), 5)).toEqual([u("a"), u("c")]);
  });

  it("passar de maxLoaded tira a visualizada há mais tempo e nunca a ativa", () => {
    expect(nextLoaded([u("a"), u("b")], state(tabs, "c"), 2)).toEqual([u("b"), u("c")]);
    expect(nextLoaded([u("b"), u("c")], state(tabs, "a"), 1)).toEqual([u("a")]);
  });

  it("aba fechada sai", () => {
    const s = state([tabs[0], tabs[2]], "c");
    expect(nextLoaded([u("a"), u("b"), u("c")], s, 5)).toEqual([u("a"), u("c")]);
  });

  it("ao iniciar só a ativa está carregada", () => {
    expect(nextLoaded([], state(tabs, "b"), 5)).toEqual([u("b")]);
  });

  it("devolve o mesmo array quando nada muda", () => {
    const loaded = [u("a"), u("c")];
    expect(nextLoaded(loaded, state(tabs, "c"), 5)).toBe(loaded);
  });
});
