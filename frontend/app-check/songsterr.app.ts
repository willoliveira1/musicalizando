import type { Page } from "@playwright/test";
import { test, expect, type AppHandle } from "./fixtures";
import { surveyCountAttr, syncCountAttr } from "../src/lib/sites/songsterrPatch";

// Popups do Songsterr (Etapa 26) — no site de verdade, que é o único lugar
// onde esses avisos existem. O Songsterr proíbe ser embutido, então ele abre
// numa janela colada: outra página do mesmo app, que o CDP enxerga.

const SONGSTERR = "https://www.songsterr.com/a/wsa/tracy-chapman-fast-car-tab-s167";

// Os contadores que o remendo mantém no <html>. São dois: a enquete aparece
// ao abrir a página e, com um contador só, esconderia o aviso das pausas nunca
// ter sido tratado.
const vezesQueAgiu = (site: Page, attr: string) =>
  site.evaluate((nome) => Number(document.documentElement.getAttribute(nome) || 0), attr);

const avisoNaTela = (site: Page) =>
  site.evaluate(() =>
    [...document.querySelectorAll('[role="dialog"]')].some((d) => /pausas de sincroniza|sync pause/i.test(d.textContent || "")),
  );

async function abrirSongsterr(app: AppHandle): Promise<Page> {
  const created = await app.api("POST", "/songs", {
    title: "Fast Car",
    artist: "Tracy Chapman",
    status: "learning",
    genre: "",
    notes: "",
    links: [{ url: SONGSTERR }],
  });
  expect(created.status).toBe(201);
  await app.page.reload();
  await app.page.locator("table tbody tr").getByRole("button", { name: "Songsterr" }).click();

  const context = app.page.context();
  await expect.poll(() => context.pages().some((p) => p.url().includes("songsterr")), { timeout: 40_000 }).toBe(true);
  const site = context.pages().find((p) => p.url().includes("songsterr"))!;
  await site.waitForLoadState("domcontentloaded");
  return site;
}

// O aviso chega por volta dos 30 s de música, e volta a cada pausa de
// sincronização; o teste espera com folga.
test("o aviso das pausas de sincronização é dispensado sozinho", async ({ app }) => {
  test.setTimeout(180_000);
  const site = await abrirSongsterr(app);

  // Esperar o player existir e mandar tocar. A classe do botão muda a cada
  // deploy do site, por isso a busca é pelo pedaço estável do nome. O clique é
  // o do Playwright (evento confiável pelo CDP, sem mouse do Windows): um
  // `element.click()` por JavaScript não conta como gesto do usuário e o áudio
  // original não chega a começar — foi o que fez este teste falhar.
  const tocar = site.locator('button[class*="_play"]').first();
  await expect(tocar).toBeVisible({ timeout: 40_000 });
  await tocar.click({ timeout: 15_000 });

  // O remendo clicou no "continuar com pausas de sincronização"...
  await expect.poll(() => vezesQueAgiu(site, syncCountAttr()), { timeout: 120_000 }).toBeGreaterThan(0);
  // ...e o aviso não ficou na tela esperando clique.
  await expect.poll(() => avisoNaTela(site), { timeout: 10_000 }).toBe(false);
});

// A enquete aparece de vez em quando (o site sorteia), então aqui ela é
// colocada na página — com o mesmo HTML que o site usa, inclusive o × que
// fecha — e o teste confere que o remendo clica nesse ×.
test("a enquete que cobre o player é fechada sozinha", async ({ app }) => {
  const site = await abrirSongsterr(app);
  const antes = await vezesQueAgiu(site, surveyCountAttr());

  await site.evaluate(() => {
    const enquete = document.createElement("aside");
    enquete.id = "screener";
    enquete.innerHTML =
      '<button id="screener" title="Fechar" aria-label="Fechar"></button>' +
      "<h2>Você poderia nos fazer um favor?</h2><p>Grave sua sessão…</p>" +
      "<button>Estou pronto</button>";
    enquete.querySelector("button")!.addEventListener("click", () => {
      (window as unknown as { fechouNoX?: boolean }).fechouNoX = true;
      enquete.remove();
    });
    document.body.appendChild(enquete);
  });

  await expect
    .poll(() => site.evaluate(() => (window as unknown as { fechouNoX?: boolean }).fechouNoX === true))
    .toBe(true);
  await expect.poll(() => site.evaluate(() => document.querySelector("aside#screener") !== null)).toBe(false);
  expect(await vezesQueAgiu(site, surveyCountAttr())).toBeGreaterThan(antes);
});
