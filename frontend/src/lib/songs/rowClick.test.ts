import { describe, expect, it } from "vitest";
import { clickOpensSong, type ClickedNode } from "./rowClick";

const caminho = (...nos: (string | ClickedNode)[]): ClickedNode[] =>
  nos.map((no) => (typeof no === "string" ? { tag: no } : no));

describe("clickOpensSong", () => {
  it("abre ao clicar no vazio da linha", () => {
    expect(clickOpensSong([])).toBe(true);
    expect(clickOpensSong(caminho("TD", "TR"))).toBe(true);
    expect(clickOpensSong(caminho("SPAN", "P", "DIV"))).toBe(true);
  });

  it("não abre ao clicar num botão", () => {
    // Links, Editar, Excluir, o nome da música e o menu de estilo.
    expect(clickOpensSong(caminho("SPAN", "BUTTON", "TD"))).toBe(false);
    expect(clickOpensSong(caminho("BUTTON"))).toBe(false);
    expect(clickOpensSong(caminho("SVG", "A"))).toBe(false);
  });

  it("não abre ao clicar no selo de status", () => {
    // O selo é um Badge do Mantine com role="button".
    expect(clickOpensSong(caminho("SPAN", { tag: "DIV", role: "button" }, "TD"))).toBe(false);
  });

  it("não abre ao clicar num item de menu aberto", () => {
    expect(clickOpensSong(caminho({ tag: "DIV", role: "menuitem" }))).toBe(false);
  });

  it("abre ao clicar na bolinha de status da gaveta", () => {
    // É enfeite (role="img"), não controle.
    expect(clickOpensSong(caminho({ tag: "DIV", role: "img" }, "DIV"))).toBe(true);
  });

  it("não se confunde com maiúsculas", () => {
    expect(clickOpensSong(caminho({ tag: "button" }))).toBe(false);
    expect(clickOpensSong(caminho({ tag: "DIV", role: "BUTTON" }))).toBe(false);
  });
});
