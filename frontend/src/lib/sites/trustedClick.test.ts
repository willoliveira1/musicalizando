import { describe, expect, it } from "vitest";
import { clickEvents, isClickPoint, MAX_TRIES, PENDING_ATTR, pendingClickExpression } from "./trustedClick";

// O comportamento da expressão (medir o elemento, ver o que está no ponto,
// desistir depois de tantas tentativas) é provado no navegador de verdade, em
// e2e/trusted-click.e2e.ts: aqui não há DOM. O que dá para prender aqui é o
// contrato dela — e os dois ajudantes, que são lógica pura.
describe("pendingClickExpression", () => {
  it("procura pelo atributo que o remendo põe e respeita o limite de tentativas", () => {
    const expr = pendingClickExpression();
    expect(expr).toContain(`[${PENDING_ATTR}]`);
    expect(expr).toContain(String(MAX_TRIES));
  });

  it("confere o que está no ponto antes de devolver: clique por coordenada acerta quem estiver lá", () => {
    expect(pendingClickExpression()).toContain("elementFromPoint");
  });

  it("é uma expressão, não um trecho de script: o Runtime.evaluate precisa de um valor", () => {
    expect(pendingClickExpression().trim().startsWith("(function")).toBe(true);
    expect(pendingClickExpression().trim().endsWith("()")).toBe(true);
  });
});

describe("isClickPoint", () => {
  it("aceita só ponto de verdade", () => {
    expect(isClickPoint({ x: 1, y: 2 })).toBe(true);
    expect(isClickPoint({ x: 0, y: 0 })).toBe(true);
    expect(isClickPoint(null)).toBe(false);
    expect(isClickPoint("x")).toBe(false);
    expect(isClickPoint({ x: 1 })).toBe(false);
    expect(isClickPoint({ x: NaN, y: 2 })).toBe(false);
    expect(isClickPoint({ x: -1, y: 2 })).toBe(false);
  });
});

describe("clickEvents", () => {
  it("o ponteiro chega antes de o botão descer", () => {
    const eventos = clickEvents({ x: 5, y: 6 });
    expect(eventos.map((e) => e.type)).toEqual(["mouseMoved", "mousePressed", "mouseReleased"]);
    expect(eventos.every((e) => e.x === 5 && e.y === 6 && e.button === "left")).toBe(true);
    expect(eventos[1].buttons).toBe(1);
    expect(eventos[2].buttons).toBe(0);
  });
});
