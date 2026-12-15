import { describe, expect, it } from "vitest";
import { PENDING_ATTR } from "./trustedClick";
import {
  isContinueLink,
  isSongsterrUrl,
  isSyncPauseDialog,
  PATCH_COUNT_ATTR,
  songsterrPatchSource,
  surveyCountAttr,
  SURVEY_ID,
  syncCountAttr,
  type DialogLink,
} from "./songsterrPatch";

// Os links do aviso de verdade, capturados no site em 2026-10-03.
const avisoDasPausas: DialogLink[] = [
  { href: "/plus", text: "Upgrade" },
  { href: "", text: "continuar com pausas de sincronização" },
];

describe("isContinueLink", () => {
  it("reconhece pelo texto, em português e em inglês", () => {
    expect(isContinueLink({ href: "/outro", text: "continuar com pausas de sincronização" })).toBe(true);
    expect(isContinueLink({ href: "/outro", text: "Or continue with sync pauses" })).toBe(true);
  });

  it("em outro idioma, vale o link que não vai a lugar nenhum", () => {
    expect(isContinueLink({ href: "", text: "continuar con pausas" })).toBe(true);
  });

  it("o botão de upgrade não é o de continuar", () => {
    expect(isContinueLink({ href: "/plus", text: "Upgrade" })).toBe(false);
  });
});

describe("isSyncPauseDialog", () => {
  it("o aviso de verdade é reconhecido", () => {
    expect(isSyncPauseDialog(avisoDasPausas, isContinueLink)).toBe(true);
  });

  it("outro diálogo do site não é clicado por engano", () => {
    // Só propaganda do Plus, sem saída de graça: não é o nosso.
    expect(isSyncPauseDialog([{ href: "/plus", text: "Upgrade" }], isContinueLink)).toBe(false);
    // Caixa de login: tem link vazio, mas nada de upgrade.
    expect(isSyncPauseDialog([{ href: "", text: "Esqueci minha senha" }], isContinueLink)).toBe(false);
    expect(isSyncPauseDialog([], isContinueLink)).toBe(false);
  });

  it("o upgrade continua reconhecido com endereço completo", () => {
    expect(isSyncPauseDialog([{ href: "https://www.songsterr.com/plus", text: "Upgrade" }, avisoDasPausas[1]], isContinueLink)).toBe(
      true,
    );
  });
});

describe("isSongsterrUrl", () => {
  it("vale para o site e os subdomínios", () => {
    expect(isSongsterrUrl("https://www.songsterr.com/a/wsa/oasis-wonderwall-tab-s27")).toBe(true);
    expect(isSongsterrUrl("https://songsterr.com/")).toBe(true);
  });

  it("não vale para os outros", () => {
    expect(isSongsterrUrl("https://www.cifraclub.com.br/oasis/wonderwall/")).toBe(false);
    expect(isSongsterrUrl("não é url")).toBe(false);
  });
});

describe("songsterrPatchSource", () => {
  const fonte = songsterrPatchSource();

  it("leva as regras junto, para rodarem dentro do site", () => {
    expect(fonte).toContain("continuar com pausas de sincroniza");
    expect(fonte).toContain(SURVEY_ID);
    expect(fonte).toContain(PATCH_COUNT_ATTR);
  });

  it("conta separado o aviso e a enquete", () => {
    expect(syncCountAttr()).toBe("data-musicalizando-songsterr-sync");
    expect(surveyCountAttr()).toBe("data-musicalizando-songsterr-survey");
    // O aviso das pausas só é marcado: quem clica nele é o app, com um clique
    // de verdade, porque o site parou de aceitar clique de script (Etapa 29).
    expect(fonte).toContain('marcar(continuar, "sync")');
    expect(fonte).toContain('insistir(enquete, fechar, "survey")');
  });

  it("marca o aviso com o atributo que o app procura", () => {
    expect(fonte).toContain(PENDING_ATTR);
  });

  it("insiste no clique, porque o primeiro cai no vazio", () => {
    // O site liga o ouvinte um instante depois de pôr o aviso na tela.
    expect(fonte).toContain("if (!elemento.isConnected) return;");
    expect(fonte).toContain("setTimeout(bater, 250)");
  });

  it("as funções injetadas não chamam uma à outra pelo nome", () => {
    // O build de produção renomeia; a chamada viraria um nome inexistente
    // dentro do site. Quem precisa de outra função recebe por parâmetro.
    expect(fonte).toContain("isSyncPauseDialog(links.map(dadosDoLink), isContinueLink)");
    expect(isSyncPauseDialog.toString()).not.toContain("isContinueLink");
  });

  it("só age no Songsterr", () => {
    expect(fonte).toContain('location.hostname.endsWith("." + HOST)');
    expect(fonte).toContain('"songsterr.com"');
  });

  it("observa o document, e não o documentElement (que ainda é null na instalação)", () => {
    expect(fonte).toContain("observe(document,");
    expect(fonte).not.toContain("observe(document.documentElement");
  });
});
