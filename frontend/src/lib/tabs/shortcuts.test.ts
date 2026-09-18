import { describe, expect, it } from "vitest";
import { shortcutAction, type ShortcutContext } from "./shortcuts";

const base: ShortcutContext = {
  key: "escape",
  source: "page",
  focusInSite: false,
  modalOpen: false,
  drawerOpen: false,
  fullscreen: false,
  justLeftFullscreen: false,
  windowFullscreen: false,
  onSiteView: true,
  hasActiveTab: true,
};

const action = (over: Partial<ShortcutContext>) => shortcutAction({ ...base, ...over });

describe("shortcutAction", () => {
  it("atalho nativo com o foco na página não faz nada (a página já recebeu a tecla)", () => {
    expect(action({ source: "native", focusInSite: false })).toBe("none");
    expect(action({ source: "native", focusInSite: false, key: "reload" })).toBe("none");
  });

  it("keydown da página com o foco dentro do site não faz nada", () => {
    expect(action({ source: "page", focusInSite: true })).toBe("none");
  });

  it("atalho nativo com o foco dentro do site age", () => {
    expect(action({ source: "native", focusInSite: true })).toBe("closeTab");
    expect(action({ source: "native", focusInSite: true, key: "reload" })).toBe("reloadTab");
  });

  it("Esc com janela de diálogo aberta deixa o Mantine fechar", () => {
    expect(action({ modalOpen: true, drawerOpen: true })).toBe("none");
  });

  it("Esc com a gaveta aberta fecha só a gaveta", () => {
    expect(action({ drawerOpen: true, fullscreen: true })).toBe("closeDrawer");
  });

  it("Esc em tela cheia sai da tela cheia", () => {
    expect(action({ fullscreen: true })).toBe("exitFullscreen");
  });

  it("Esc logo depois de sair da tela cheia não fecha a aba", () => {
    expect(action({ justLeftFullscreen: true })).toBe("none");
  });

  it("Esc que o Go viu em tela cheia nunca fecha a aba, mesmo com a tela cheia já encerrada", () => {
    expect(action({ source: "native", focusInSite: true, windowFullscreen: true })).toBe("none");
    expect(action({ source: "native", focusInSite: true, windowFullscreen: true, fullscreen: true })).toBe("exitFullscreen");
  });

  it("Esc no site com aba ativa fecha a aba", () => {
    expect(action({})).toBe("closeTab");
  });

  it("Esc fora da rota da aba não fecha abas", () => {
    expect(action({ onSiteView: false })).toBe("none");
    expect(action({ hasActiveTab: false })).toBe("none");
  });

  it("F5 recarrega só com um site na tela", () => {
    expect(action({ key: "reload" })).toBe("reloadTab");
    expect(action({ key: "reload", onSiteView: false })).toBe("none");
  });
});
