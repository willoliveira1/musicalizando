import { describe, expect, it } from "vitest";
import { intervalName } from "./intervals";

describe("intervalName", () => {
  it("tabela base", () => {
    const names = Array.from({ length: 12 }, (_, i) => intervalName(i, "major"));
    expect(names).toEqual(["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"]);
  });

  it("acordes com nona chamam o 2 de 9", () => {
    expect(intervalName(2, "add9")).toBe("9");
    expect(intervalName(2, "9")).toBe("9");
    expect(intervalName(2, "13")).toBe("9");
    expect(intervalName(2, "sus2")).toBe("2");
  });

  it("alterações do tipo", () => {
    expect(intervalName(1, "7b9")).toBe("b9");
    expect(intervalName(3, "7#9")).toBe("#9");
    expect(intervalName(5, "11")).toBe("11");
    expect(intervalName(6, "9#11")).toBe("#11");
    expect(intervalName(8, "aug")).toBe("#5");
    expect(intervalName(8, "maj7#5")).toBe("#5");
    expect(intervalName(9, "dim7")).toBe("bb7");
    expect(intervalName(9, "13")).toBe("13");
    expect(intervalName(9, "6")).toBe("6");
  });

  it("aceita diferença negativa ou acima de uma oitava", () => {
    expect(intervalName(-3, "major")).toBe("6");
    expect(intervalName(16, "major")).toBe("3");
  });
});
