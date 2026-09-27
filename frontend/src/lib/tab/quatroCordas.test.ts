import { describe, expect, it } from "vitest";
import { historyReduce, initialHistory } from "./history";
import { emptyColumn, losesNotes, newDocument, resizeDocument, type TabDocument } from "./model";
import { parseAsciiTab } from "./parse";
import { renderTabText } from "./render";
import { reduce, initialState } from "./editor";

// Baixo e ukulele têm 4 cordas (Etapa 22): quem manda é a afinação, não mais
// um número fixo de 6.
const BAIXO = ["E1", "A1", "D2", "G2"];
const UKULELE = ["G4", "C4", "E4", "A4"];
const VIOLAO = ["E2", "A2", "D3", "G3", "B3", "E4"];

// Só as linhas de tablatura (o texto exportado traz "Pauta N:" e linhas vazias).
const linhasDaTab = (texto: string) => texto.split("\n").filter((linha) => linha.includes("|"));

function comNota(doc: TabDocument, tuning: string[], corda: number, digito: string): TabDocument {
  let state = initialState(doc);
  for (let i = 0; i < corda; i++) {
    state = reduce(state, { type: "move", dir: "up" }, tuning);
  }
  return reduce(state, { type: "digit", digit: digito, now: 0 }, tuning).doc;
}

describe("editor com 4 cordas", () => {
  it("as colunas nascem com uma casa por corda", () => {
    const state = reduce(initialState(newDocument()), { type: "digit", digit: "3", now: 0 }, BAIXO);
    expect(state.doc.staves[0].columns[0]).toHaveLength(4);
  });

  it("o cursor não passa da última corda", () => {
    let state = initialState(newDocument());
    for (let i = 0; i < 10; i++) {
      state = reduce(state, { type: "move", dir: "up" }, BAIXO);
    }
    expect(state.cursor.string).toBe(3); // no violão seria 5
  });

  it("a coluna de técnica também nasce com 4 casas", () => {
    let state = reduce(initialState(newDocument()), { type: "digit", digit: "5", now: 0 }, BAIXO);
    state = reduce(state, { type: "technique", token: "h" }, BAIXO);
    for (const coluna of state.doc.staves[0].columns) {
      expect(coluna).toHaveLength(4);
    }
  });

  it("desfazer mantém o cursor dentro das 4 cordas", () => {
    let history = initialHistory(comNota(newDocument(), BAIXO, 3, "5"));
    history = historyReduce(history, { type: "undo" }, BAIXO);
    expect(history.present.cursor.string).toBeLessThanOrEqual(3);
  });
});

describe("desenho com 4 cordas", () => {
  it("o baixo sai com 4 linhas, da mais aguda para a mais grave", () => {
    const doc = comNota(newDocument(), BAIXO, 0, "3");
    const linhas = linhasDaTab(renderTabText(doc, BAIXO));
    expect(linhas).toHaveLength(4);
    expect(linhas[0].startsWith("G")).toBe(true); // G2, a mais aguda do baixo
    expect(linhas[3].startsWith("E")).toBe(true); // E1, a mais grave
    expect(linhas[3]).toContain("3");
  });

  it("o ukulele sai com 4 linhas na ordem do braço, mesmo com o sol agudo", () => {
    const doc = newDocument();
    doc.staves[0].columns.push(emptyColumn(4));
    const linhas = linhasDaTab(renderTabText(doc, UKULELE));
    expect(linhas).toHaveLength(4);
    // Índice 0 é a 4ª corda (o sol), que desenha embaixo mesmo sendo aguda.
    expect(linhas[0].startsWith("A")).toBe(true);
    expect(linhas[3].startsWith("G")).toBe(true);
  });

  it("o violão continua com 6 linhas", () => {
    const doc = comNota(newDocument(), VIOLAO, 0, "0");
    expect(linhasDaTab(renderTabText(doc, VIOLAO))).toHaveLength(6);
  });
});

describe("leitura de texto com 4 cordas", () => {
  const textoBaixo = ["G|---------|", "D|---------|", "A|----3----|", "E|-5-------|"].join("\n");

  it("lê uma tablatura de baixo", () => {
    const { staves, warnings } = parseAsciiTab(textoBaixo, 4);
    expect(warnings).toEqual([]);
    expect(staves).toHaveLength(1);
    const colunas = staves[0].columns;
    expect(colunas[0]).toHaveLength(4);
    // 5 na corda mais grave (índice 0) e 3 na seguinte.
    expect(colunas.some((c) => c[0] === "5")).toBe(true);
    expect(colunas.some((c) => c[1] === "3")).toBe(true);
  });

  it("não confunde um texto de 4 cordas com um de 6", () => {
    const { staves, warnings } = parseAsciiTab(textoBaixo, 6);
    expect(staves).toEqual([]);
    expect(warnings[0]).toContain("6 cordas");
  });
});

describe("trocar de instrumento", () => {
  it("encolher de 6 para 4 mantém as cordas graves e avisa o que se perde", () => {
    const doc = comNota(comNota(newDocument(), VIOLAO, 0, "3"), VIOLAO, 5, "7");
    expect(losesNotes(doc, 4)).toBe(true);

    const menor = resizeDocument(doc, 4);
    for (const coluna of menor.staves[0].columns) {
      expect(coluna).toHaveLength(4);
    }
    // A nota da 6ª corda (índice 0) fica; a da 1ª (índice 5) sai.
    expect(menor.staves[0].columns.some((c) => c[0] === "3")).toBe(true);
  });

  it("crescer de 4 para 6 não perde nada", () => {
    const doc = comNota(newDocument(), BAIXO, 0, "5");
    expect(losesNotes(doc, 6)).toBe(false);

    const maior = resizeDocument(doc, 6);
    expect(maior.staves[0].columns[0]).toHaveLength(6);
    expect(maior.staves[0].columns.some((c) => c[0] === "5")).toBe(true);
  });

  it("sem notas nas cordas que somem, não há o que avisar", () => {
    const doc = comNota(newDocument(), VIOLAO, 0, "3");
    expect(losesNotes(doc, 4)).toBe(false);
  });
});
