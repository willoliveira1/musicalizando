import type { Page } from "@playwright/test";
import { test, expect, type AppHandle } from "./fixtures";

// Chordify (Etapa 27). O site faz verificação "não sou um robô", que só passa
// numa página de verdade — e o app estava atrapalhando essa página de duas
// formas: abrindo-a com medidas de dispositivo emuladas mesmo sem zoom, e
// instalando nela remendos que só servem a outros sites.
//
// Clicar no "não sou um robô" é do usuário; o que dá para provar aqui é que o
// app não deixa mais nada no caminho.

const CHORDIFY = "https://chordify.net/chords/play-the-fool-future-mondays-topic";

async function abrirChordify(app: AppHandle): Promise<Page> {
  const res = await app.api("POST", "/songs", {
    title: "Play The Fool",
    artist: "Future Mondays",
    status: "learning",
    genre: "",
    notes: "",
    links: [{ url: CHORDIFY }],
  });
  expect(res.status).toBe(201);
  await app.page.reload();
  await app.page.getByRole("navigation").waitFor();
  await app.page.locator("table tbody tr").getByRole("button", { name: "Link" }).click();

  // A janela colada é outra página do mesmo app: o CDP enxerga as duas.
  const context = app.page.context();
  await expect
    .poll(() => context.pages().some((p) => p.url().includes("chordify.net")), { timeout: 40_000 })
    .toBe(true);
  const site = context.pages().find((p) => p.url().includes("chordify.net"))!;
  await site.waitForLoadState("domcontentloaded").catch(() => {});
  return site;
}

test("Chordify abre em janela colada, sem medidas emuladas e sem remendo de outro site", async ({ app }) => {
  const site = await abrirChordify(app);

  // Em 100% a janela fica com a escala de verdade da tela, a mesma que o app
  // enxerga. Com as medidas emuladas que o app mandava antes, ela passava a
  // ser a do zoom (1) e desencontrava da real.
  const doApp = await app.page.evaluate(() => window.devicePixelRatio);
  await expect.poll(() => site.evaluate(() => window.devicePixelRatio)).toBe(doApp);

  // E o app registra que não emulou nada.
  await expect.poll(() => app.readLog()).toContain("msg=site.zoom_applied");
  const linhas = app
    .readLog()
    .split("\n")
    .filter((l) => l.includes("site.zoom_applied") && l.includes("chordify.net"));
  expect(linhas.length).toBeGreaterThan(0);
  expect(linhas[linhas.length - 1]).toContain("emulado=false");

  // O remendo de cookies do Cifra Club não tocou nesta página: document.cookie
  // continua sendo o do próprio navegador.
  const cookieNativo = await site.evaluate(() => {
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
    return String(desc?.get).includes("native code");
  });
  expect(cookieNativo).toBe(true);

  // E a tela do app não desenha iframe nenhum para este site.
  expect(await app.page.locator("iframe").count()).toBe(0);
});
