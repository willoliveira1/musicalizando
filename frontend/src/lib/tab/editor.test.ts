import { describe, expect, it } from "vitest";
import { TUNING_PRESETS } from "../music/tunings";
import { initialState, reduce, type EditorAction, type EditorState } from "./editor";
import { newDocument } from "./model";
import { staveLines, layoutStave } from "./render";

const STANDARD = TUNING_PRESETS[0].notes;

const start = (width = 60): EditorState => initialState({ ...newDocument(), staveWidth: width });

const run = (state: EditorState, actions: EditorAction[]) =>
  actions.reduce((current, action) => reduce(current, action, STANDARD), state);

const digit = (d: string, now = 0): EditorAction => ({ type: "digit", digit: d, now });
const move = (dir: "left" | "right" | "up" | "down"): EditorAction => ({ type: "move", dir });
const tokens = (state: EditorState, stave = 0) => state.doc.staves[stave].columns.map((c) => c.filter(Boolean).join(""));

describe("dígitos", () => {
  it("dois dígitos rápidos na mesma célula viram um número", () => {
    const state = run(start(), [digit("1", 0), digit("2", 300)]);
    expect(tokens(state)).toEqual(["12"]);
  });

  it("número acima de 24 não junta: fica só o último dígito", () => {
    expect(tokens(run(start(), [digit("2", 0), digit("5", 100)]))).toEqual(["5"]);
  });

  it("depois de 800 ms o dígito substitui", () => {
    expect(tokens(run(start(), [digit("1", 0), digit("2", 900)]))).toEqual(["2"]);
  });

  it("três dígitos não viram um número de três casas", () => {
    expect(tokens(run(start(), [digit("1", 0), digit("2", 100), digit("3", 200)]))).toEqual(["3"]);
  });

  it("o cursor não anda ao digitar", () => {
    const state = run(start(), [digit("5", 0)]);
    expect(state.cursor.column).toBe(0);
  });

  it("cada coluna nova entra no fim", () => {
    const state = run(start(), [digit("5", 0), move("right"), digit("7", 1000)]);
    expect(tokens(state)).toEqual(["5", "7"]);
  });
});

describe("técnicas", () => {
  it("5 h 7 gera três colunas na corda do cursor", () => {
    const state = run(start(), [digit("5", 0), { type: "technique", token: "h" }, digit("7", 1000)]);
    expect(tokens(state)).toEqual(["5", "h", "7"]);
    expect(staveLines(layoutStave(state.doc.staves[0], STANDARD, 7))[5]).toBe("E|--5h7---");
  });

  it("técnica no meio do stave abre espaço para a próxima nota", () => {
    // 5 _ 7 com o cursor na primeira coluna: a técnica não pode comer o 7.
    let state = run(start(), [digit("5", 0), move("right"), digit("7", 1000)]);
    state = run(state, [{ type: "setCursor", cursor: { stave: 0, column: 0, string: 0 } }]);
    state = run(state, [{ type: "technique", token: "p" }]);
    expect(tokens(state)).toEqual(["5", "p", "", "7"]);
    expect(state.cursor.column).toBe(2);
  });
});

describe("edição", () => {
  it("backspace limpa a célula e só depois anda", () => {
    let state = run(start(), [digit("5", 0)]);
    state = run(state, [{ type: "backspace" }]);
    expect(tokens(state)).toEqual([""]);
    expect(state.cursor.column).toBe(0);

    state = run(state, [{ type: "backspace" }]);
    expect(state.cursor.column).toBe(0); // já estava na primeira coluna
  });

  it("delete remove a coluna inteira", () => {
    let state = run(start(), [digit("5", 0), move("right"), digit("7", 1000)]);
    state = run(state, [{ type: "setCursor", cursor: { stave: 0, column: 0, string: 0 } }, { type: "deleteColumn" }]);
    expect(tokens(state)).toEqual(["7"]);
  });

  it("espaço no fim cria uma pausa", () => {
    const state = run(start(), [digit("5", 0), move("right"), { type: "space" }]);
    expect(tokens(state)).toEqual(["5", ""]);
    expect(state.cursor.column).toBe(2);
  });

  it("enter divide o stave no cursor", () => {
    let state = run(start(), [digit("5", 0), move("right"), digit("7", 1000)]);
    state = run(state, [{ type: "setCursor", cursor: { stave: 0, column: 1, string: 0 } }, { type: "splitStave" }]);
    expect(tokens(state, 0)).toEqual(["5"]);
    expect(tokens(state, 1)).toEqual(["7"]);
    expect(state.cursor).toEqual({ stave: 1, column: 0, string: 0 });
  });
});

describe("cursor", () => {
  it("↑ para na corda de cima e ↓ na de baixo", () => {
    const up = run(start(), [move("up"), move("up"), move("up"), move("up"), move("up"), move("up")]);
    expect(up.cursor.string).toBe(5);
    expect(run(up, [move("down"), move("down"), move("down"), move("down"), move("down"), move("down")]).cursor.string).toBe(0);
  });

  it("← na primeira coluna volta para o fim do stave anterior", () => {
    let state = run(start(), [digit("5", 0), move("right"), digit("7", 1000)]);
    state = run(state, [{ type: "setCursor", cursor: { stave: 0, column: 1, string: 0 } }, { type: "splitStave" }]);
    state = run(state, [move("left")]);
    expect(state.cursor).toEqual({ stave: 0, column: 1, string: 0 });
  });

  it("→ no fim do stave vai para o começo do próximo", () => {
    let state = run(start(), [digit("5", 0), move("right"), digit("7", 1000)]);
    state = run(state, [{ type: "setCursor", cursor: { stave: 0, column: 1, string: 0 } }, { type: "splitStave" }]);
    state = run(state, [{ type: "setCursor", cursor: { stave: 0, column: 1, string: 0 } }, move("right")]);
    expect(state.cursor).toEqual({ stave: 1, column: 0, string: 0 });
  });
});

describe("stave automático", () => {
  it("quando a linha passa da largura, a coluna nova vai para um stave novo", () => {
    let state = start(12); // cabe pouca coisa
    for (let i = 0; i < 5; i++) {
      state = run(state, [digit("5", i * 1000), move("right")]);
    }
    expect(state.doc.staves.length).toBeGreaterThan(1);
    const first = staveLines(layoutStave(state.doc.staves[0], STANDARD, 12))[5];
    expect(first.length - 2).toBeLessThanOrEqual(12);
    expect(state.cursor.stave).toBe(state.doc.staves.length - 1);
  });
});
