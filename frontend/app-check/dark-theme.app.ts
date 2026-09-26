import type { Frame } from "@playwright/test";
import { test, expect, type AppHandle } from "./fixtures";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const UG = "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144";

// Liga ou desliga o tema escuro e reabre a tela, que é quando o hook aplica a
// escolha (a preferência é lida no carregamento).
async function setDarkTheme(app: AppHandle, darkTheme: "on" | "off") {
  const res = await app.api("PUT", "/settings/sites", { cifraClubVersion: "current", darkTheme });
  expect(res.status).toBe(200);
  await app.page.reload();
  await app.page.getByRole("navigation").waitFor();
}

async function criarMusica(app: AppHandle, url: string) {
  const res = await app.api("POST", "/songs", {
    title: "Wonderwall",
    artist: "Oasis",
    status: "learning",
    genre: "",
    notes: "",
    links: [{ url }],
  });
  expect(res.status).toBe(201);
}

async function abrirLink(app: AppHandle, site: string) {
  await app.page
    .locator("table tbody tr")
    .filter({ hasText: "Wonderwall" })
    .getByRole("button", { name: site })
    .click();
}

async function frameOf(app: AppHandle, url: string): Promise<Frame> {
  const host = new URL(url).hostname;
  await expect.poll(() => app.page.frames().some((f) => f.url().includes(host)), { timeout: 40_000 }).toBe(true);
  const frame = app.page.frames().find((f) => f.url().includes(host))!;
  await frame.waitForLoadState("domcontentloaded").catch(() => {});
  return frame;
}

// Cor do fundo da página do site, que é o que o usuário vê.
const fundo = (frame: Frame) => frame.evaluate(() => getComputedStyle(document.body).backgroundColor);

// rgb(27,27,27) é escuro; rgb(255,255,255) é claro.
function brilho(cor: string): number {
  const [r, g, b] = cor.match(/\d+/g)!.map(Number);
  return (r + g + b) / 3;
}

test("com o tema escuro ligado, o site embutido abre escuro", async ({ app }) => {
  await criarMusica(app, CIFRA);
  await setDarkTheme(app, "on");

  await abrirLink(app, "Cifra Club");
  const frame = await frameOf(app, CIFRA);

  // Sem o tema, o Cifra Club abre com fundo branco (rgb(255,255,255)).
  await expect.poll(async () => brilho(await fundo(frame)), { timeout: 30_000 }).toBeLessThan(80);
});

test("desligando o tema, o site volta a abrir claro", async ({ app }) => {
  await criarMusica(app, CIFRA);
  await setDarkTheme(app, "off");

  await abrirLink(app, "Cifra Club");
  const frame = await frameOf(app, CIFRA);

  await expect.poll(async () => brilho(await fundo(frame)), { timeout: 30_000 }).toBeGreaterThan(200);
});

test("a janela colada também recebe o tema escuro", async ({ app }) => {
  await criarMusica(app, UG);
  await setDarkTheme(app, "on");

  await abrirLink(app, "Ultimate Guitar");

  const context = app.page.context();
  await expect
    .poll(() => context.pages().some((p) => p.url().includes("ultimate-guitar")), { timeout: 40_000 })
    .toBe(true);
  const janela = context.pages().find((p) => p.url().includes("ultimate-guitar"))!;
  await janela.waitForLoadState("domcontentloaded");

  await expect
    .poll(() => janela.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches), { timeout: 30_000 })
    .toBe(true);
});
