import { describe, expect, it } from "vitest";
import { applyLinkInfo, isHttpUrl, mapSongErrors } from "./songForm";

describe("applyLinkInfo", () => {
  it("nome já digitado continua e só o artista é preenchido", () => {
    const result = applyLinkInfo({ title: "Minha versão", artist: "" }, { title: "Wonderwall", artist: "Oasis" });
    expect(result).toEqual({ title: "Minha versão", artist: "Oasis" });
  });

  it("campo só com espaços conta como vazio", () => {
    const result = applyLinkInfo({ title: "   ", artist: "Oasis" }, { title: "Wonderwall", artist: "" });
    expect(result.title).toBe("Wonderwall");
  });

  it("info com campos vazios não apaga nada", () => {
    const result = applyLinkInfo({ title: "Wonderwall", artist: "Oasis" }, { title: "", artist: "" });
    expect(result).toEqual({ title: "Wonderwall", artist: "Oasis" });
  });
});

describe("isHttpUrl", () => {
  it("aceita https com host", () => {
    expect(isHttpUrl("https://x.com")).toBe(true);
  });

  it("rejeita ftp", () => {
    expect(isHttpUrl("ftp://x")).toBe(false);
  });

  it("rejeita texto sem esquema", () => {
    expect(isHttpUrl("abc")).toBe(false);
  });

  it("rejeita https sem host", () => {
    expect(isHttpUrl("https://")).toBe(false);
  });
});

describe("mapSongErrors", () => {
  it("mapeia campos simples e links.N.url", () => {
    const result = mapSongErrors({ title: "Obrigatório", "links.1.url": "URL inválida" });
    expect(result.title).toBe("Obrigatório");
    expect(result.linkUrls[1]).toBe("URL inválida");
  });

  it("sem fields retorna vazio", () => {
    const result = mapSongErrors(undefined);
    expect(result).toEqual({ linkUrls: {} });
  });
});
