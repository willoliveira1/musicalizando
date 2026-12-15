// Clique de verdade dentro de um site embutido (Etapa 29).
//
// O remendo do Songsterr (Etapa 26) clicava no link "continuar com pausas de
// sincronização" com `elemento.click()`. Medido no site de verdade em
// 2026-11-22: o remendo acha e clica — o contador sobe —, mas o aviso **não
// sai**; o mesmo link clicado pelo CDP sai na hora. Ou seja, o site passou a
// exigir um gesto de usuário ali, e um script injetado na página não tem como
// produzir isso.
//
// A saída é dividir o trabalho: o script na página **marca** o que precisa ser
// clicado, e o app, que já tem o canal DevTools aberto, manda o clique por
// `Input.dispatchMouseEvent` — que o navegador trata como gesto de verdade.
// Nada disso usa o mouse do Windows: é um evento entregue àquela janela.

// Atributo que o script põe no elemento a ser clicado.
export const PENDING_ATTR = "data-musicalizando-clicar";

// Quantas vezes o app insiste no mesmo elemento antes de desistir. O site liga
// o ouvinte um instante depois de pôr o aviso na tela, então o primeiro clique
// pode cair no vazio (achado na Etapa 26).
export const MAX_TRIES = 10;

export type ClickPoint = { x: number; y: number };

// pendingClickExpression devolve o JavaScript que o app manda a página avaliar.
// Ele responde o ponto a clicar, ou null quando não há nada a fazer.
//
// É texto montado aqui, e não uma função passada por `toString()`, de
// propósito: o build de produção renomeia o que uma função injetada chama, e
// isso já fez remendo nascer sem fazer nada (Etapa 26).
//
// Três cuidados, porque clicar por coordenada é clicar no que estiver lá:
//
// 1. elemento fora da tela (largura ou altura zero) não vale;
// 2. o que está no ponto tem de ser o próprio elemento ou algo dentro dele —
//    se outra coisa cobriu, o clique seria em outra coisa;
// 3. depois de MAX_TRIES o elemento é desmarcado, para o app não ficar
//    clicando para sempre num aviso que não responde.
export function pendingClickExpression(attr: string = PENDING_ATTR, maxTries: number = MAX_TRIES): string {
  return `(function () {
  var el = document.querySelector('[${attr}]');
  if (!el) return null;

  var tentativas = Number(el.getAttribute('${attr}') || 0) + 1;
  if (tentativas > ${maxTries}) { el.removeAttribute('${attr}'); return null; }
  el.setAttribute('${attr}', String(tentativas));

  var r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;

  var x = r.left + r.width / 2;
  var y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;

  var noPonto = document.elementFromPoint(x, y);
  if (!noPonto || !(noPonto === el || el.contains(noPonto))) return null;

  return { x: x, y: y };
})()`;
}

// isClickPoint confere o que voltou da página antes de o app clicar: resposta
// estranha não vira clique às cegas.
export function isClickPoint(value: unknown): value is ClickPoint {
  if (typeof value !== "object" || value === null) return false;
  const { x, y } = value as Record<string, unknown>;
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0;
}

export type ClickEvent = ClickPoint & {
  type: "mouseMoved" | "mousePressed" | "mouseReleased";
  button: "left";
  buttons: number;
  clickCount: number;
};

// Os eventos de um clique, na ordem que o navegador espera. Sem o mouseMoved
// antes, o site não vê o ponteiro chegar ao link.
export function clickEvents(point: ClickPoint): ClickEvent[] {
  return [
    { type: "mouseMoved" as const, buttons: 0, clickCount: 0 },
    { type: "mousePressed" as const, buttons: 1, clickCount: 1 },
    { type: "mouseReleased" as const, buttons: 0, clickCount: 1 },
  ].map((e) => ({ ...e, ...point, button: "left" as const }));
}
