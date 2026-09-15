import { describe, expect, it } from "vitest";
import { formatDateTime, formatKB } from "./format";

describe("formatDateTime", () => {
  it("formata data e hora no fuso informado", () => {
    const result = formatDateTime("2026-09-14T21:30:00Z", "America/Sao_Paulo");
    expect(result).toContain("14/09/2026");
    expect(result).toContain("18:30");
  });
});

describe("formatKB", () => {
  it("arredonda para 1 casa decimal", () => {
    expect(formatKB(1536)).toBe("1,5 KB");
  });

  it("omite a casa decimal quando o resultado é inteiro", () => {
    expect(formatKB(2048)).toBe("2 KB");
  });
});
