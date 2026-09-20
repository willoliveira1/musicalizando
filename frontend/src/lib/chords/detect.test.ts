import { describe, expect, it } from "vitest";
import { detectChord } from "./detect";

const names = (frets: number[]) => detectChord(frets).map((c) => c.name);

describe("detectChord", () => {
  it("acordes abertos comuns", () => {
    expect(names([-1, 3, 2, 0, 1, 0])[0]).toBe("C");
    expect(names([0, 2, 2, 0, 0, 0])[0]).toBe("Em");
    expect(names([-1, 0, 2, 2, 1, 0])[0]).toBe("Am");
    expect(names([-1, -1, 0, 2, 3, 2])[0]).toBe("D");
    expect(names([3, 2, 0, 0, 0, 3])[0]).toBe("G");
    expect(names([-1, -1, 0, 2, 3, 1])[0]).toBe("Dm");
  });

  it("x02010 é Am7, com C6 como alternativa (o baixo é A)", () => {
    const found = names([-1, 0, 2, 0, 1, 0]);
    expect(found[0]).toBe("Am7");
    expect(found).toContain("C6");
    expect(found.indexOf("Am7")).toBeLessThan(found.indexOf("C6"));
  });

  it("acorde de 4 notas sem a quinta também é reconhecido", () => {
    // G7 sem quinta: G B F
    expect(names([3, -1, 3, 4, -1, -1])[0]).toBe("G7");
  });

  it("limita aos tipos conhecidos pelo dicionário", () => {
    const withPower = detectChord([-1, -1, 0, 2, 3, -1]).map((c) => c.suffix);
    expect(withPower).toContain("5");
    const onlyKnown = detectChord([-1, -1, 0, 2, 2, -1], ["major", "minor"]).map((c) => c.suffix);
    expect(onlyKnown).not.toContain("5");
  });

  it("menos de duas cordas soando não vira acorde", () => {
    expect(detectChord([-1, -1, -1, -1, -1, 3])).toEqual([]);
  });

  it("forma sem acorde conhecido devolve lista vazia", () => {
    expect(detectChord([1, 2, 3, 4, 5, 6])).toEqual([]);
  });
});
