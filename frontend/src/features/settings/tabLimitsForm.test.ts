import { describe, expect, it } from "vitest";
import {
  adjustLoaded,
  fromTabLimits,
  sameAsSaved,
  toTabLimits,
  validateTabLimits,
  type TabLimitsForm,
} from "./tabLimitsForm";

const form = (over: Partial<TabLimitsForm> = {}): TabLimitsForm => ({
  maxOpen: 10,
  unlimited: false,
  maxLoaded: 5,
  ...over,
});

describe("validateTabLimits", () => {
  it("valores padrão são válidos", () => {
    expect(validateTabLimits(form())).toEqual({});
  });

  it.each<number | "">(["", 0, 101, 2.5])("abertas = %s dá erro em maxOpen", (maxOpen) => {
    expect(validateTabLimits(form({ maxOpen, maxLoaded: 1 })).maxOpen).toBeDefined();
  });

  it.each<number | "">(["", 0, 21, 1.5])("carregadas = %s dá erro em maxLoaded", (maxLoaded) => {
    expect(validateTabLimits(form({ maxOpen: 100, maxLoaded })).maxLoaded).toBeDefined();
  });

  it("carregadas maior que abertas dá erro em maxLoaded", () => {
    expect(validateTabLimits(form({ maxOpen: 3, maxLoaded: 4 }))).toEqual({
      maxLoaded: "Não pode ser maior que o máximo de abas abertas",
    });
  });

  it("com Sem limite, carregadas 20 é válido e abertas é ignorado", () => {
    expect(validateTabLimits(form({ unlimited: true, maxOpen: "", maxLoaded: 20 }))).toEqual({});
  });
});

describe("toTabLimits", () => {
  it("com limite", () => {
    expect(toTabLimits(form({ maxOpen: 7, maxLoaded: 3 }))).toEqual({ maxOpen: 7, maxLoaded: 3 });
  });

  it("sem limite vira maxOpen null", () => {
    expect(toTabLimits(form({ unlimited: true }))).toEqual({ maxOpen: null, maxLoaded: 5 });
  });
});

describe("fromTabLimits", () => {
  it("sem limite guarda o número anterior no campo", () => {
    expect(fromTabLimits({ maxOpen: null, maxLoaded: 5 }, 12)).toEqual({ maxOpen: 12, unlimited: true, maxLoaded: 5 });
  });

  it("com limite", () => {
    expect(fromTabLimits({ maxOpen: 8, maxLoaded: 2 })).toEqual({ maxOpen: 8, unlimited: false, maxLoaded: 2 });
  });
});

describe("adjustLoaded", () => {
  it("baixa carregadas quando abertas fica menor", () => {
    expect(adjustLoaded(form({ maxOpen: 2, maxLoaded: 5 }))).toEqual(form({ maxOpen: 2, maxLoaded: 2 }));
  });

  it("não mexe quando não precisa", () => {
    const f = form({ maxOpen: 8, maxLoaded: 5 });
    expect(adjustLoaded(f)).toBe(f);
  });

  it("não mexe com Sem limite nem com abertas inválido", () => {
    expect(adjustLoaded(form({ unlimited: true, maxOpen: 2 })).maxLoaded).toBe(5);
    expect(adjustLoaded(form({ maxOpen: "" })).maxLoaded).toBe(5);
    expect(adjustLoaded(form({ maxOpen: 0 })).maxLoaded).toBe(5);
  });
});

describe("sameAsSaved", () => {
  it("compara com limite", () => {
    expect(sameAsSaved(form(), { maxOpen: 10, maxLoaded: 5 })).toBe(true);
    expect(sameAsSaved(form({ maxLoaded: 3 }), { maxOpen: 10, maxLoaded: 5 })).toBe(false);
  });

  it("compara sem limite", () => {
    expect(sameAsSaved(form({ unlimited: true }), { maxOpen: null, maxLoaded: 5 })).toBe(true);
    expect(sameAsSaved(form({ unlimited: true }), { maxOpen: 10, maxLoaded: 5 })).toBe(false);
  });
});
