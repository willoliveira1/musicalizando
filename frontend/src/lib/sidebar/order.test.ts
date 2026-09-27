import { describe, expect, it } from "vitest";
import {
  defaultSidebarItems,
  isHidden,
  moveItem,
  toggleHidden,
  visibleItems,
  type SidebarItem,
} from "./order";

const ids = (items: SidebarItem[]) => items.map((i) => i.id);

describe("moveItem", () => {
  it("leva o item para cima", () => {
    expect(ids(moveItem(defaultSidebarItems, 1, 0))).toEqual(["chords", "repertoire", "tabs"]);
  });

  it("leva o item para baixo", () => {
    expect(ids(moveItem(defaultSidebarItems, 0, 2))).toEqual(["chords", "tabs", "repertoire"]);
  });

  it("soltar no mesmo lugar não muda nada", () => {
    expect(moveItem(defaultSidebarItems, 1, 1)).toBe(defaultSidebarItems);
  });

  it("índice fora da lista não muda nada", () => {
    expect(moveItem(defaultSidebarItems, 0, 5)).toBe(defaultSidebarItems);
    expect(moveItem(defaultSidebarItems, -1, 0)).toBe(defaultSidebarItems);
  });

  it("não mexe na lista original", () => {
    const antes = ids(defaultSidebarItems);
    moveItem(defaultSidebarItems, 2, 0);
    expect(ids(defaultSidebarItems)).toEqual(antes);
  });
});

describe("toggleHidden e visibleItems", () => {
  it("esconde e mostra de novo", () => {
    const escondido = toggleHidden(defaultSidebarItems, "tabs");
    expect(isHidden(escondido, "tabs")).toBe(true);
    expect(ids(visibleItems(escondido))).toEqual(["repertoire", "chords"]);

    const devolta = toggleHidden(escondido, "tabs");
    expect(isHidden(devolta, "tabs")).toBe(false);
    expect(ids(visibleItems(devolta))).toEqual(["repertoire", "chords", "tabs"]);
  });

  it("esconder respeita a ordem escolhida", () => {
    const reordenado = moveItem(defaultSidebarItems, 2, 0); // tabs, repertoire, chords
    const comEscondida = toggleHidden(reordenado, "repertoire");
    expect(ids(visibleItems(comEscondida))).toEqual(["tabs", "chords"]);
  });

  it("dá para esconder todas (Configurações continua no menu, fora desta lista)", () => {
    let items = defaultSidebarItems;
    for (const id of ["repertoire", "chords", "tabs"] as const) {
      items = toggleHidden(items, id);
    }
    expect(visibleItems(items)).toEqual([]);
  });
});
