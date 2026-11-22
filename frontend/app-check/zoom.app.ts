import type { Frame } from "@playwright/test";
import { test, expect, type AppHandle } from "./fixtures";

// Zoom por site (Etapa 24). O que importa não é o CSS aplicado, e sim o site
// refluir: se o viewport dele encolhe, é zoom de verdade — foi assim que a
// investigação escolheu o caminho.

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const UG = "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144";

async function abrir(app: AppHandle, url: string, botao: string) {
  const res = await app.api("POST", "/songs", {
    title: "Wonderwall",
    artist: "Oasis",
    status: "learning",
    genre: "",
    notes: "",
    links: [{ url }],
  });
  expect(res.status).toBe(201);
  await app.page.reload();
  await app.page.getByRole("navigation").waitFor();
  await app.page.locator("table tbody tr").getByRole("button", { name: botao }).click();
}

async function frameOf(app: AppHandle, url: string): Promise<Frame> {
  const host = new URL(url).hostname;
  await expect.poll(() => app.page.frames().some((f) => f.url().includes(host)), { timeout: 40_000 }).toBe(true);
  const frame = app.page.frames().find((f) => f.url().includes(host))!;
  await frame.waitForLoadState("domcontentloaded").catch(() => {});
  return frame;
}

const viewport = (alvo: Frame | import("@playwright/test").Page) =>
  alvo.evaluate(() => document.documentElement.clientWidth);

test("aumentar o zoom faz o site embutido refluir", async ({ app }) => {
  await abrir(app, CIFRA, "Cifra Club");
  const frame = await frameOf(app, CIFRA);

  const antes = await viewport(frame);
  expect(antes).toBeGreaterThan(400);

  // 100% → 110% → 125%.
  await app.page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await app.page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await expect(app.page.getByRole("button", { name: /^Zoom do site:/ })).toHaveText("125%");

  await expect.poll(() => viewport(frame), { timeout: 15_000 }).toBeLessThan(antes * 0.9);

  // Voltar ao normal devolve a largura de antes. A comparação tem folga de
  // uma barra de rolagem (~20 px): a página do Cifra Club carrega conteúdo
  // enquanto o teste roda e a barra vai e vem, o que fazia a igualdade exata
  // falhar sem nada de errado com o zoom (visto em 2026-11-21: 1029 × 1044).
  await app.page.getByRole("button", { name: /^Zoom do site:/ }).click();
  await expect
    .poll(() => viewport(frame), { timeout: 15_000 })
    .toBeGreaterThan(antes - 20);
  expect(await viewport(frame)).toBeLessThan(antes + 20);
});

test("o zoom também chega na janela colada", async ({ app }) => {
  await abrir(app, UG, "Ultimate Guitar");

  const context = app.page.context();
  await expect
    .poll(() => context.pages().some((p) => p.url().includes("ultimate-guitar")), { timeout: 40_000 })
    .toBe(true);
  const janela = context.pages().find((p) => p.url().includes("ultimate-guitar"))!;
  await janela.waitForLoadState("domcontentloaded");

  const antes = await viewport(janela);
  expect(antes).toBeGreaterThan(400);

  await app.page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await app.page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await expect(app.page.getByRole("button", { name: /^Zoom do site:/ })).toHaveText("125%");


  // A janela do site não tem iframe nosso: o zoom vai pelas medidas do
  // dispositivo, pelo canal DevTools.
  await expect.poll(() => viewport(janela), { timeout: 15_000 }).toBeLessThan(antes * 0.9);
});

test("o zoom escolhido continua depois de fechar e abrir o app", async ({ app }) => {
  await abrir(app, CIFRA, "Cifra Club");
  await frameOf(app, CIFRA);

  await app.page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await expect(app.page.getByRole("button", { name: /^Zoom do site:/ })).toHaveText("110%");

  await app.restart();
  await expect(app.page.getByRole("button", { name: /^Zoom do site:/ })).toHaveText("110%");

  const frame = await frameOf(app, CIFRA);
  const largura = await viewport(frame);
  const semZoom = await app.page.evaluate(() => document.querySelector("iframe")!.clientWidth);
  // Com 110%, o site enxerga menos largura do que o espaço que ocupa na tela.
  expect(largura).toBeLessThan(semZoom);
});
