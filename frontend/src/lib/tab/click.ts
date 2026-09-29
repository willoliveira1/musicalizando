// Para onde o cursor vai quando se clica num pedaço da pauta (Etapa 23).
//
// Antes só o número era clicável, então clicar nos traços em volta — ou no
// vazio depois da última nota — não fazia nada.

import type { Cursor } from "./editor";
import type { Segment } from "./render";

export type ClickTarget = {
  stave: number;
  string: number;
  columns: number; // quantas colunas a pauta tem
};

export function cursorForSegment(segment: Segment, target: ClickTarget): Cursor {
  const { stave, string, columns } = target;

  // Casa e separador pertencem a uma coluna: o clique vai para ela. O
  // separador é o da coluna seguinte, que é o que o olho espera ao mirar o
  // espaço antes do número.
  if ((segment.kind === "cell" || segment.kind === "sep") && segment.column !== undefined) {
    return { stave, string, column: segment.column };
  }

  // Fim da pauta, preenchimento e o separador do fim (que não tem coluna):
  // o cursor vai para o fim, que é onde a próxima nota entra.
  return { stave, string, column: columns };
}
