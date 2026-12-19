import { describe, expect, it } from "vitest";
import { formatDateTime, formatKB, formatSize } from "./format";

describe("formatSize", () => {
  it("usa KB inteiros abaixo de 1 MB", () => {
    expect(formatSize(250 * 1024 + 300)).toBe("250 KB");
    expect(formatSize(1023 * 1024)).toBe("1.023 KB");
  });

  it("nunca mostra 0 KB", () => {
    expect(formatSize(10)).toBe("1 KB");
  });

  it("usa MB com uma casa a partir de 1 MB", () => {
    expect(formatSize(1024 * 1024)).toBe("1,0 MB");
    expect(formatSize(9.3 * 1024 * 1024)).toBe("9,3 MB");
  });
});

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
