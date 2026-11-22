// Passar o mouse no ícone da barra lateral recolhe e expande, como o clique
// (Etapa 27).
//
// O ponteiro parado não pode alternar sozinho. Ao trocar de estado a barra
// muda de largura e o ícone do outro estado nasce ali perto; se ele nascer
// debaixo de um ponteiro parado, o navegador manda "mouse entrou" mesmo sem
// ninguém ter mexido no mouse — e a barra ficaria indo e voltando. Foi o que
// aconteceu nos testes de interface que clicam em "Minimizar menu": a barra
// recolhia e expandia de novo no mesmo instante.
//
// O que separa um caso do outro não é tempo nem posição (o evento sintético
// não traz a posição de verdade): é ter havido movimento do ponteiro. Quem
// insere um elemento debaixo do ponteiro não gera `mousemove`; quem move o
// mouse até o outro ícone, gera.

export type HoverGate = {
  /** O ponteiro se mexeu. */
  pointerMoved: () => void;
  /** Houve uma troca de estado; daqui até o próximo movimento, o portão fecha. */
  toggled: () => void;
  /** O "mouse entrou" deve agir? */
  allows: () => boolean;
};

export function createHoverGate(): HoverGate {
  // Começa aberto: antes da primeira troca não há nada que o ponteiro possa
  // estar repetindo.
  let moved = true;
  return {
    pointerMoved: () => {
      moved = true;
    },
    toggled: () => {
      moved = false;
    },
    allows: () => moved,
  };
}
