import { describe, expect, it } from "vitest";
import { createHoverGate } from "./hoverToggle";

describe("createHoverGate", () => {
  it("antes de qualquer troca, passar o mouse vale", () => {
    expect(createHoverGate().allows()).toBe(true);
  });

  // O caso que fazia a barra ir e voltar: o ícone do outro estado nasce
  // debaixo do ponteiro parado e o navegador manda "mouse entrou" sozinho.
  it("depois de uma troca, sem o ponteiro andar, não vale", () => {
    const gate = createHoverGate();
    gate.toggled();
    expect(gate.allows()).toBe(false);
  });

  it("o ponteiro andando reabre o portão", () => {
    const gate = createHoverGate();
    gate.toggled();
    gate.pointerMoved();
    expect(gate.allows()).toBe(true);
  });

  it("cada troca fecha de novo", () => {
    const gate = createHoverGate();
    gate.toggled();
    gate.pointerMoved();
    gate.toggled();
    expect(gate.allows()).toBe(false);
  });
});
