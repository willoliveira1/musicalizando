import { describe, expect, it } from "vitest";
import { APP_ORIGIN } from "./darkTheme";
import { needsMetricsOverride, patchesFor } from "./patches";

describe("patchesFor", () => {
  it("a tela do app recebe os remendos de site: é por ela que eles chegam aos iframes das abas", () => {
    expect(patchesFor(`${APP_ORIGIN}/#/aba`, "off")).toEqual({
      cookies: true,
      overlay: false,
      songsterr: true,
    });
  });

  it("janela colada do Songsterr recebe só o remendo dos popups", () => {
    expect(patchesFor("https://www.songsterr.com/a/wsa/cure-friday-im-in-love-tab-s93", "off")).toEqual({
      cookies: false,
      overlay: false,
      songsterr: true,
    });
  });

  it("janela colada do Chordify não recebe remendo nenhum", () => {
    expect(patchesFor("https://chordify.net/chords/play-the-fool-future-mondays-topic", "off")).toEqual({
      cookies: false,
      overlay: false,
      songsterr: false,
    });
  });

  it("Ultimate Guitar também fica sem remendo", () => {
    expect(patchesFor("https://tabs.ultimate-guitar.com/tab/6077507", "off").cookies).toBe(false);
    expect(patchesFor("https://tabs.ultimate-guitar.com/tab/6077507", "off").songsterr).toBe(false);
  });

  it("o Cifra Club numa janela própria continua recebendo o remendo de cookies", () => {
    expect(patchesFor("https://www.cifraclub.com.br/oasis/wonderwall/", "off").cookies).toBe(true);
  });

  it("escurecer por cima vale para qualquer site, com o tema ligado", () => {
    expect(patchesFor("https://chordify.net/chords/x", "on").overlay).toBe(true);
    expect(patchesFor("https://chordify.net/chords/x", "off").overlay).toBe(false);
  });

  // A janela colada é anexada antes de navegar: não dá para saber que site é.
  // Instalar e tirar depois é o único jeito de o script valer na primeira
  // carga da página do Cifra Club e do Songsterr.
  it("alvo que ainda não navegou recebe os remendos, para não perder a primeira carga", () => {
    for (const url of ["", "about:blank", "chrome://newtab/"]) {
      expect(patchesFor(url, "off")).toEqual({
        cookies: true,
        overlay: false,
        songsterr: true,
      });
    }
  });
});

describe("needsMetricsOverride", () => {
  it("em 100% não emula nada", () => {
    expect(needsMetricsOverride(1)).toBe(false);
  });

  it("com zoom, emula", () => {
    expect(needsMetricsOverride(1.25)).toBe(true);
    expect(needsMetricsOverride(0.8)).toBe(true);
  });
});
