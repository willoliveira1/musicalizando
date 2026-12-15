// Popups do Songsterr (Etapa 26). Tocando com o áudio original, por volta dos
// 30 segundos o site para a música e vende o Plus; a saída de graça é o link
// "Ou continuar com pausas de sincronização", que o usuário tinha que clicar
// toda vez. E há a enquete que cobre a barra do player.
//
// Medido no site de verdade: o aviso aparece aos 30 s e volta aos ~50 s.
//
// As funções abaixo são **injetadas na página** pelo próprio código delas
// (`toString()`), então precisam ser autocontidas: nada de chamar helpers de
// fora, senão elas quebram dentro do site.

import { PENDING_ATTR } from "./trustedClick";

export const SONGSTERR_HOST = "songsterr.com";

// A enquete tem id, e não só classe gerada no build: é a âncora estável dela.
export const SURVEY_ID = "screener";

// Quantas vezes o remendo agiu, no <html>, para o teste do app de verdade ler.
// Um contador por tipo: senão a enquete, que aparece ao abrir a página,
// esconderia o fato de o aviso das pausas nunca ter sido tratado.
export const PATCH_COUNT_ATTR = "data-musicalizando-songsterr";
export const syncCountAttr = () => `${PATCH_COUNT_ATTR}-sync`;
export const surveyCountAttr = () => `${PATCH_COUNT_ATTR}-survey`;

export type DialogLink = { href: string; text: string };

// O link que leva de volta à música. O texto cobre pt-BR e inglês; o `href`
// vazio é a rede de segurança para outros idiomas, porque no aviso ele é o
// único link que não vai a lugar nenhum (o de upgrade aponta para /plus).
export function isContinueLink(link: DialogLink): boolean {
  if (/continuar com pausas de sincroniza|continue with sync pause/i.test(link.text)) return true;
  return link.href === "";
}

// É o aviso das pausas? Exige os dois sinais juntos — o botão de upgrade e um
// link de continuar —, para nenhum outro diálogo do site ser clicado por
// engano. Não depende de idioma nem das classes, que mudam a cada deploy.
//
// `continua` chega por parâmetro em vez de a função chamar `isContinueLink`
// direto: as duas são injetadas no site como texto, e o build de produção
// renomeia o que uma chama da outra — a chamada viraria um nome que não existe
// lá dentro. Foi assim que o remendo nasceu sem fazer nada no app de verdade.
export function isSyncPauseDialog(links: DialogLink[], continua: (link: DialogLink) => boolean): boolean {
  return links.some((link) => /\/plus(\/|$|\?|#)/.test(link.href)) && links.some(continua);
}

export function isSongsterrUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith(SONGSTERR_HOST);
  } catch {
    return false;
  }
}

// Script instalado em toda página nova pelo canal DevTools. O MutationObserver
// é em `document` de propósito: o script roda antes de a página existir e
// `document.documentElement` ainda é null nessa hora (foi o que fez a primeira
// tentativa não clicar em nada).
export function songsterrPatchSource(): string {
  return `(function () {
  var isContinueLink = ${isContinueLink.toString()};
  var isSyncPauseDialog = ${isSyncPauseDialog.toString()};
  var HOST = ${JSON.stringify(SONGSTERR_HOST)};
  var SURVEY_ID = ${JSON.stringify(SURVEY_ID)};
  var COUNT = ${JSON.stringify(PATCH_COUNT_ATTR)};
  var PENDING = ${JSON.stringify(PENDING_ATTR)};
  try {
    if (location.hostname !== HOST && !location.hostname.endsWith("." + HOST)) return;

    var tratados = new WeakSet();
    var contar = function (tipo) {
      var raiz = document.documentElement;
      if (!raiz) return;
      var attr = COUNT + "-" + tipo;
      raiz.setAttribute(attr, String(Number(raiz.getAttribute(attr) || 0) + 1));
    };

    // Clicar uma vez só não basta: o site liga o ouvinte do clique um instante
    // depois de pôr o aviso na tela, então o primeiro clique cai no vazio
    // (medido no app de verdade: o aviso ficava lá, já contado como tratado).
    // Insiste por ~3 s e para assim que o elemento sai da página.
    var insistir = function (elemento, alvo, tipo) {
      var tentativas = 0;
      var bater = function () {
        if (!elemento.isConnected) return;
        alvo.click();
        if (++tentativas < 12) setTimeout(bater, 250);
      };
      bater();
      contar(tipo);
    };

    // O aviso das pausas deixou de responder a clique de script (medido em
    // 2026-11-22): o site passou a exigir gesto de usuário ali. Então aqui só
    // marcamos o link — quem clica de verdade é o app, pelo canal DevTools
    // (src/lib/sites/trustedClick.ts).
    var marcar = function (alvo, tipo) {
      alvo.setAttribute(PENDING, "0");
      contar(tipo);
    };

    var dadosDoLink = function (a) {
      return { href: a.getAttribute("href") || "", text: a.textContent || "" };
    };

    var varrer = function () {
      // O aviso das pausas: clicar no link que volta para a música.
      var dialogos = document.querySelectorAll('[role="dialog"]');
      for (var i = 0; i < dialogos.length; i++) {
        var dialogo = dialogos[i];
        if (tratados.has(dialogo)) continue;
        var links = [].slice.call(dialogo.querySelectorAll("a"));
        if (!isSyncPauseDialog(links.map(dadosDoLink), isContinueLink)) continue;
        var continuar = null;
        for (var j = 0; j < links.length; j++) {
          if (isContinueLink(dadosDoLink(links[j]))) { continuar = links[j]; break; }
        }
        if (!continuar) continue;
        tratados.add(dialogo);
        marcar(continuar, "sync");
      }

      // A enquete: fechar no × dela, como o usuário faria.
      // O botão de fechar repete o mesmo id da enquete, então a busca é pela
      // tag junto com o id.
      var enquete = document.querySelector("aside#" + SURVEY_ID);
      if (enquete && !tratados.has(enquete)) {
        var fechar = enquete.querySelector("button[aria-label], button[title]");
        tratados.add(enquete);
        if (fechar) { insistir(enquete, fechar, "survey"); } else { enquete.remove(); contar("survey"); }
      }
    };

    new MutationObserver(varrer).observe(document, { childList: true, subtree: true });
    varrer();
  } catch (e) {
    console.warn("remendo do Songsterr falhou", e);
  }
})();`;
}
