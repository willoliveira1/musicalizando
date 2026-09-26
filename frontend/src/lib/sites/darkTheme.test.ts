import { describe, expect, it } from "vitest";
import { APP_ORIGIN, emulatedMediaParams, isAppTarget, isPageTarget } from "./darkTheme";

describe("emulatedMediaParams", () => {
  it("ligado, diz ao site que o usuário prefere escuro", () => {
    expect(emulatedMediaParams("on")).toEqual({
      features: [{ name: "prefers-color-scheme", value: "dark" }],
    });
  });

  it("desligado, desfaz a emulação (nenhuma feature)", () => {
    expect(emulatedMediaParams("off")).toEqual({ features: [] });
  });
});

describe("isAppTarget", () => {
  it("reconhece a tela do app", () => {
    expect(isAppTarget(`${APP_ORIGIN}/#/aba`)).toBe(true);
    expect(isAppTarget(APP_ORIGIN)).toBe(true);
  });

  it("não confunde com a janela de um site", () => {
    expect(isAppTarget("https://tabs.ultimate-guitar.com/tab/oasis/wonderwall")).toBe(false);
    expect(isAppTarget("https://www.cifraclub.com.br/oasis/wonderwall/")).toBe(false);
  });
});

describe("isPageTarget", () => {
  it("só páginas recebem o tema", () => {
    expect(isPageTarget({ type: "page" })).toBe(true);
    expect(isPageTarget({ type: "iframe" })).toBe(false);
    expect(isPageTarget({ type: "service_worker" })).toBe(false);
    expect(isPageTarget({})).toBe(false);
  });
});
