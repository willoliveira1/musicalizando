import { describe, expect, it } from "vitest";
import { embedUrl, openMode, parseStartSeconds, siteTarget } from "./sites";

describe("openMode", () => {
  it.each([
    ["cifraclub", "embed"],
    ["youtube", "embed"],
    ["other", "check"],
    ["ultimateguitar", "window"],
    ["songsterr", "window"],
  ] as const)("%s → %s", (provider, mode) => {
    expect(openMode(provider)).toBe(mode);
  });
});

describe("embedUrl", () => {
  it.each([
    ["https://www.youtube.com/watch?v=6hzrDeceEKc", "https://www.youtube.com/embed/6hzrDeceEKc"],
    ["https://m.youtube.com/watch?v=6hzrDeceEKc&list=abc", "https://www.youtube.com/embed/6hzrDeceEKc"],
    ["https://youtu.be/6hzrDeceEKc", "https://www.youtube.com/embed/6hzrDeceEKc"],
    ["https://www.youtube.com/shorts/6hzrDeceEKc", "https://www.youtube.com/embed/6hzrDeceEKc"],
    ["https://www.youtube.com/live/6hzrDeceEKc?feature=share", "https://www.youtube.com/embed/6hzrDeceEKc"],
    ["https://www.youtube.com/embed/6hzrDeceEKc", "https://www.youtube.com/embed/6hzrDeceEKc"],
  ])("%s", (url, want) => {
    expect(embedUrl(url, "youtube")).toBe(want);
  });

  it.each([
    ["https://www.youtube.com/watch?v=6hzrDeceEKc&t=90", "?start=90"],
    ["https://youtu.be/6hzrDeceEKc?t=90s", "?start=90"],
    ["https://www.youtube.com/watch?v=6hzrDeceEKc&t=1m30s", "?start=90"],
  ])("mantém o tempo inicial de %s", (url, suffix) => {
    expect(embedUrl(url, "youtube")).toBe(`https://www.youtube.com/embed/6hzrDeceEKc${suffix}`);
  });

  it.each([
    "https://www.youtube.com/@oasis",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/watch",
    "não é url",
  ])("YouTube sem vídeo → null (%s)", (url) => {
    expect(embedUrl(url, "youtube")).toBeNull();
  });

  it("outros sites devolvem a URL como veio", () => {
    const url = "https://www.cifraclub.com.br/oasis/wonderwall/?tom=G";
    expect(embedUrl(url, "cifraclub")).toBe(url);
    expect(embedUrl("https://exemplo.com/a", "other")).toBe("https://exemplo.com/a");
  });
});

describe("parseStartSeconds", () => {
  it.each([
    ["90", 90],
    ["90s", 90],
    ["1m30s", 90],
    ["1h", 3600],
    ["0", null],
    ["abc", null],
    [null, null],
  ] as const)("%s → %s", (raw, want) => {
    expect(parseStartSeconds(raw)).toBe(want);
  });
});

describe("siteTarget", () => {
  it("YouTube sem vídeo vira conferência com a URL original", () => {
    expect(siteTarget("https://www.youtube.com/@oasis", "youtube")).toEqual({
      mode: "check",
      src: "https://www.youtube.com/@oasis",
    });
  });

  it("YouTube com vídeo usa o player", () => {
    expect(siteTarget("https://youtu.be/6hzrDeceEKc", "youtube")).toEqual({
      mode: "embed",
      src: "https://www.youtube.com/embed/6hzrDeceEKc",
    });
  });

  it("sites que bloqueiam abrem em janela colada, com a URL original", () => {
    expect(siteTarget("https://www.songsterr.com/a/wsa/x", "songsterr")).toEqual({
      mode: "window",
      src: "https://www.songsterr.com/a/wsa/x",
    });
  });
});
