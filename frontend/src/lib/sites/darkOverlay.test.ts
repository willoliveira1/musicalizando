import { describe, expect, it } from "vitest";
import { APP_ORIGIN } from "./darkTheme";
import { DARK_OVERLAY_STYLE_ID, darkOverlayCss, darkOverlaySource, pageIsLight, shouldDarken } from "./darkOverlay";

const cores = (bodyBackground: string, htmlBackground = "rgba(0, 0, 0, 0)", colorScheme = "normal") => ({
  bodyBackground,
  htmlBackground,
  colorScheme,
});

describe("pageIsLight", () => {
  it("branco é claro", () => {
    expect(pageIsLight(cores("rgb(255, 255, 255)"))).toBe(true);
  });

  it("o escuro do site não é mexido", () => {
    // Cifra Club versão atual, medido no app de verdade.
    expect(pageIsLight(cores("rgb(27, 27, 27)"))).toBe(false);
  });

  it("color-scheme dark já basta, mesmo com fundo transparente", () => {
    expect(pageIsLight(cores("rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)", "dark"))).toBe(false);
  });

  it("fundo transparente cai para o de trás", () => {
    // Versão anterior do Cifra Club: body transparente sobre html branco.
    expect(pageIsLight(cores("rgba(0, 0, 0, 0)", "rgb(255, 255, 255)"))).toBe(true);
    expect(pageIsLight(cores("rgba(0, 0, 0, 0)", "rgb(17, 17, 17)"))).toBe(false);
  });

  it("sem nada definido, o navegador pinta branco", () => {
    expect(pageIsLight(cores("", ""))).toBe(true);
  });
});

describe("shouldDarken", () => {
  const janelaColada = { origin: "https://tabs.ultimate-guitar.com", isTop: true, parentIsTop: false };
  const siteNaAba = { origin: "https://www.cifraclub.com.br", isTop: false, parentIsTop: true };
  const anuncioDentroDoSite = { origin: "https://ads.example.com", isTop: false, parentIsTop: false };
  const telaDoApp = { origin: APP_ORIGIN, isTop: true, parentIsTop: false };

  it("age no site da aba e na janela colada", () => {
    expect(shouldDarken(siteNaAba, APP_ORIGIN)).toBe(true);
    expect(shouldDarken(janelaColada, APP_ORIGIN)).toBe(true);
  });

  it("nunca age na tela do app", () => {
    expect(shouldDarken(telaDoApp, APP_ORIGIN)).toBe(false);
  });

  it("não age dentro de um anúncio embutido no site", () => {
    // Ele já é invertido junto com o site; inverter de novo o deixaria claro.
    expect(shouldDarken(anuncioDentroDoSite, APP_ORIGIN)).toBe(false);
  });
});

describe("darkOverlayCss", () => {
  const css = darkOverlayCss();

  it("pinta claro para poder inverter", () => {
    // Com color-scheme dark o navegador já pinta escuro e a inversão devolveria
    // branco — foi o erro medido no app antes de acertar.
    expect(css).toContain("color-scheme: light");
    expect(css).not.toContain("color-scheme: dark");
  });

  it("inverte a página de forma suave", () => {
    expect(css).toContain("html { filter: invert(0.9) hue-rotate(180deg)");
  });

  it("desinverte a mídia, para as fotos não ficarem em negativo", () => {
    expect(css).toMatch(/img, video, iframe[^}]+invert\(0\.9\)/);
  });
});

describe("darkOverlaySource", () => {
  const source = darkOverlaySource();

  it("leva junto as duas decisões, sem depender de nada do app", () => {
    expect(source).toContain("shouldDarken");
    expect(source).toContain("pageIsLight");
    // O que roda na página é o código destas funções, não uma cópia à mão.
    expect(source).toContain("parentIsTop");
    expect(source).toContain("hue-rotate(180deg)");
    expect(source).toContain(DARK_OVERLAY_STYLE_ID);
  });

  it("conhece a origem do app por valor, não por constante", () => {
    expect(source).toContain(JSON.stringify(APP_ORIGIN));
  });

  it("só aplica depois que a página carrega, e uma vez só", () => {
    expect(source).toContain("DOMContentLoaded");
    expect(source).toContain("document.getElementById(ID)");
  });

  it("é um script válido e autocontido", () => {
    // Compila? (não executa: só prova que não ficou com sintaxe quebrada)
    expect(() => new Function(source)).not.toThrow();
  });
});
