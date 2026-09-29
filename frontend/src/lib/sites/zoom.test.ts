import { describe, expect, it } from "vitest";
import { DEFAULT_ZOOM, hostOf, nextZoom, withZoom, zoomFor, zoomLabel, ZOOM_STEPS } from "./zoom";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const OUTRA_DO_CIFRA = "https://www.cifraclub.com.br/legiao-urbana/tempo-perdido/";
const YOUTUBE = "https://www.youtube.com/watch?v=6hzrDeceEKc";

describe("zoomFor", () => {
  it("sem nada guardado, é 100%", () => {
    expect(zoomFor({}, CIFRA)).toBe(DEFAULT_ZOOM);
  });

  it("o zoom vale para o site inteiro, não só para a página", () => {
    const map = { "www.cifraclub.com.br": 1.3 };
    expect(zoomFor(map, CIFRA)).toBe(1.3);
    expect(zoomFor(map, OUTRA_DO_CIFRA)).toBe(1.3);
    expect(zoomFor(map, YOUTUBE)).toBe(DEFAULT_ZOOM);
  });

  it("valor estragado vira 100%", () => {
    expect(zoomFor({ "www.cifraclub.com.br": 0 }, CIFRA)).toBe(DEFAULT_ZOOM);
    expect(zoomFor({ "www.cifraclub.com.br": NaN }, CIFRA)).toBe(DEFAULT_ZOOM);
  });

  it("URL sem domínio não quebra", () => {
    expect(hostOf("não é url")).toBe("");
    expect(zoomFor({ "": 2 }, "não é url")).toBe(DEFAULT_ZOOM);
  });
});

describe("nextZoom", () => {
  it("anda um passo de cada vez", () => {
    expect(nextZoom(1, "in")).toBe(1.1);
    expect(nextZoom(1.1, "in")).toBe(1.25);
    expect(nextZoom(1, "out")).toBe(0.9);
    expect(nextZoom(0.9, "out")).toBe(0.8);
  });

  it("para nas pontas", () => {
    const maior = ZOOM_STEPS[ZOOM_STEPS.length - 1];
    const menor = ZOOM_STEPS[0];
    expect(nextZoom(maior, "in")).toBe(maior);
    expect(nextZoom(menor, "out")).toBe(menor);
  });

  it("valor fora dos passos cai no vizinho certo", () => {
    expect(nextZoom(1.2, "in")).toBe(1.25);
    expect(nextZoom(1.2, "out")).toBe(1.1);
  });
});

describe("withZoom", () => {
  it("guarda por domínio", () => {
    expect(withZoom({}, CIFRA, 1.5)).toEqual({ "www.cifraclub.com.br": 1.5 });
  });

  it("voltar a 100% tira o site do mapa", () => {
    const map = { "www.cifraclub.com.br": 1.5, "www.youtube.com": 1.25 };
    expect(withZoom(map, CIFRA, 1)).toEqual({ "www.youtube.com": 1.25 });
  });

  it("não mexe no mapa original", () => {
    const map = { "www.cifraclub.com.br": 1.5 };
    withZoom(map, YOUTUBE, 2);
    expect(map).toEqual({ "www.cifraclub.com.br": 1.5 });
  });

  it("URL sem domínio não entra no mapa", () => {
    expect(withZoom({}, "não é url", 1.5)).toEqual({});
  });
});

describe("zoomLabel", () => {
  it("mostra em porcentagem redonda", () => {
    expect(zoomLabel(1)).toBe("100%");
    expect(zoomLabel(1.25)).toBe("125%");
    expect(zoomLabel(0.67)).toBe("67%");
  });
});
