import { describe, expect, it } from "vitest";
import { ariaSort, defaultSongSort, nextSongSort } from "./sorting";

describe("nextSongSort", () => {
  it("coluna nova começa crescente", () => {
    expect(nextSongSort(defaultSongSort, "title")).toEqual({ column: "title", dir: "asc" });
    expect(nextSongSort({ column: "title", dir: "desc" }, "genre")).toEqual({ column: "genre", dir: "asc" });
  });

  it("a mesma coluna inverte", () => {
    const asc = nextSongSort(defaultSongSort, "status");
    expect(asc).toEqual({ column: "status", dir: "asc" });
    const desc = nextSongSort(asc, "status");
    expect(desc).toEqual({ column: "status", dir: "desc" });
    expect(nextSongSort(desc, "status")).toEqual({ column: "status", dir: "asc" });
  });

  it("o padrão é artista crescente", () => {
    expect(defaultSongSort).toEqual({ column: "artist", dir: "asc" });
    // Clicar no artista, que já é o padrão, inverte em vez de repetir.
    expect(nextSongSort(defaultSongSort, "artist")).toEqual({ column: "artist", dir: "desc" });
  });
});

describe("ariaSort", () => {
  it("marca só a coluna ativa", () => {
    const sort = { column: "genre", dir: "desc" } as const;
    expect(ariaSort(sort, "genre")).toBe("descending");
    expect(ariaSort(sort, "title")).toBe("none");
    expect(ariaSort({ column: "genre", dir: "asc" }, "genre")).toBe("ascending");
  });
});
