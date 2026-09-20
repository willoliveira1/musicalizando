import { describe, expect, it } from "vitest";
import { TUNING_PRESETS } from "../music/tunings";
import { setClipboard, type EditorAction } from "./editor";
import { historyReduce, initialHistory, type History, type HistoryAction } from "./history";
import { newDocument } from "./model";

const STANDARD = TUNING_PRESETS[0].notes;

const start = () => initialHistory(newDocument());
const run = (history: History, actions: HistoryAction[]) =>
  actions.reduce((current, action) => historyReduce(current, action, STANDARD), history);

const digit = (d: string, now = 0): EditorAction => ({ type: "digit", digit: d, now });
const tokens = (history: History, stave = 0) =>
  history.present.doc.staves[stave].columns.map((c) => c.filter(Boolean).join(""));

describe("desfazer e refazer", () => {
  it("dois dígitos na mesma célula contam como um passo", () => {
    let history = run(start(), [digit("1", 0), digit("2", 300)]);
    expect(tokens(history)).toEqual(["12"]);

    history = run(history, [{ type: "undo" }]);
    expect(tokens(history)).toEqual([]);
  });

  it("dígitos separados no tempo são dois passos", () => {
    let history = run(start(), [digit("1", 0), digit("2", 2000)]);
    expect(tokens(history)).toEqual(["2"]);

    history = run(history, [{ type: "undo" }]);
    expect(tokens(history)).toEqual(["1"]);
  });

  it("refazer volta o que foi desfeito", () => {
    let history = run(start(), [digit("5", 0)]);
    history = run(history, [{ type: "undo" }, { type: "redo" }]);
    expect(tokens(history)).toEqual(["5"]);
  });

  it("uma edição nova apaga o que dava para refazer", () => {
    let history = run(start(), [digit("5", 0), { type: "move", dir: "right" }, digit("7", 2000)]);
    history = run(history, [{ type: "undo" }]);
    expect(history.future).toHaveLength(1);

    history = run(history, [digit("9", 4000)]);
    expect(history.future).toHaveLength(0);
  });

  it("desfazer com histórico vazio não muda nada", () => {
    const history = start();
    expect(run(history, [{ type: "undo" }, { type: "redo" }])).toBe(history);
  });

  it("mover o cursor não entra no histórico", () => {
    const history = run(start(), [digit("5", 0), { type: "move", dir: "right" }, { type: "move", dir: "up" }]);
    expect(history.past).toHaveLength(1);
  });

  it("o cursor volta para uma posição que existe depois de desfazer", () => {
    let history = run(start(), [digit("5", 0), { type: "move", dir: "right" }, digit("7", 2000)]);
    history = run(history, [{ type: "move", dir: "right" }, { type: "undo" }, { type: "undo" }]);
    const columns = history.present.doc.staves[0].columns.length;
    expect(history.present.cursor.column).toBeLessThanOrEqual(columns);
  });
});

describe("seleção e área de transferência", () => {
  const threeColumns = () =>
    run(start(), [
      digit("1", 0),
      { type: "move", dir: "right" },
      digit("2", 2000),
      { type: "move", dir: "right" },
      digit("3", 4000),
      { type: "setCursor", cursor: { stave: 0, column: 0, string: 0 } },
    ]);

  it("shift+→ estende a seleção", () => {
    const history = run(threeColumns(), [
      { type: "extendSelection", dir: "right" },
      { type: "extendSelection", dir: "right" },
    ]);
    expect(history.present.selection).toEqual({ stave: 0, from: 0, to: 2 });
  });

  it("copiar e colar repete as colunas", () => {
    let history = run(threeColumns(), [{ type: "extendSelection", dir: "right" }, { type: "copy" }]);
    history = run(history, [{ type: "setCursor", cursor: { stave: 0, column: 3, string: 0 } }, { type: "paste" }]);
    expect(tokens(history)).toEqual(["1", "2", "3", "1", "2"]);
  });

  it("recortar tira as colunas e colar põe no lugar novo", () => {
    let history = run(threeColumns(), [{ type: "extendSelection", dir: "right" }, { type: "cut" }]);
    expect(tokens(history)).toEqual(["3"]);

    history = run(history, [{ type: "setCursor", cursor: { stave: 0, column: 1, string: 0 } }, { type: "paste" }]);
    expect(tokens(history)).toEqual(["3", "1", "2"]);
  });

  it("duplicar repete a seleção logo depois dela", () => {
    const history = run(threeColumns(), [{ type: "extendSelection", dir: "right" }, { type: "duplicate" }]);
    expect(tokens(history)).toEqual(["1", "2", "1", "2", "3"]);
  });

  it("sem seleção, copiar pega a coluna do cursor", () => {
    setClipboard([]);
    let history = run(threeColumns(), [{ type: "copy" }]);
    history = run(history, [{ type: "setCursor", cursor: { stave: 0, column: 3, string: 0 } }, { type: "paste" }]);
    expect(tokens(history)).toEqual(["1", "2", "3", "1"]);
  });

  it("inserir coluna abre espaço antes do cursor", () => {
    const history = run(threeColumns(), [{ type: "insertColumn" }]);
    expect(tokens(history)).toEqual(["", "1", "2", "3"]);
  });

  it("desfazer volta um colar inteiro de uma vez", () => {
    let history = run(threeColumns(), [{ type: "extendSelection", dir: "right" }, { type: "copy" }]);
    history = run(history, [{ type: "setCursor", cursor: { stave: 0, column: 3, string: 0 } }, { type: "paste" }]);
    history = run(history, [{ type: "undo" }]);
    expect(tokens(history)).toEqual(["1", "2", "3"]);
  });
});

describe("staves", () => {
  it("adicionar e excluir stave", () => {
    let history = run(start(), [{ type: "addStave" }]);
    expect(history.present.doc.staves).toHaveLength(2);

    history = run(history, [{ type: "deleteStave", stave: 1 }]);
    expect(history.present.doc.staves).toHaveLength(1);
  });

  it("excluir o único stave deixa ele vazio", () => {
    let history = run(start(), [{ type: "digit", digit: "5", now: 0 }]);
    history = run(history, [{ type: "deleteStave", stave: 0 }]);
    expect(history.present.doc.staves).toHaveLength(1);
    expect(tokens(history)).toEqual([]);
  });
});
