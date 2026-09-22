import { describe, expect, it } from "vitest";
import { cookiePatchSource, isCifraClubUrl } from "./cookiePatch";

describe("cookiePatchSource", () => {
  it("só age no Cifra Club", () => {
    const source = cookiePatchSource("current");
    expect(source).toContain("location.hostname");
    expect(source).toContain("cifraclub");

    // A expressão gerada aceita o site e recusa outros domínios.
  });

  it("faz toda gravação sair como SameSite=None; Secure", () => {
    const source = cookiePatchSource("current");
    expect(source).toContain('text += "; SameSite=None"');
    expect(source).toContain('text += "; Secure"');
  });

  it("grava o tabpage de cada versão", () => {
    expect(cookiePatchSource("current")).toContain("tabpage=next;");
    expect(cookiePatchSource("legacy")).toContain("tabpage=default;");
  });

  it("o script roda sozinho e não quebra fora do site", () => {
    // Executa o script num ambiente falso, como se fosse outra página.
    const run = (hostname: string) => {
      const doc: Record<string, unknown> = {};
      const fn = new Function("location", "Document", "Object", "document", "console", cookiePatchSource("legacy"));
      const descriptors: Record<string, PropertyDescriptor> = {};
      const fakeObject = {
        getOwnPropertyDescriptor: () => ({ get: () => "", set: () => {} }),
        defineProperty: (_t: unknown, key: string, d: PropertyDescriptor) => {
          descriptors[key] = d;
        },
      };
      fn({ hostname }, { prototype: {} }, fakeObject, doc, { warn: () => {} });
      return descriptors;
    };

    expect(Object.keys(run("www.cifraclub.com.br"))).toEqual(["cookie"]);
    expect(Object.keys(run("www.youtube.com"))).toEqual([]);
  });
});

describe("isCifraClubUrl", () => {
  it("reconhece os endereços do site", () => {
    expect(isCifraClubUrl("https://www.cifraclub.com.br/oasis/wonderwall/")).toBe(true);
    expect(isCifraClubUrl("https://cifraclub.com.br/x")).toBe(true);
    expect(isCifraClubUrl("https://www.youtube.com/embed/abc")).toBe(false);
    expect(isCifraClubUrl("não é url")).toBe(false);
  });
});
