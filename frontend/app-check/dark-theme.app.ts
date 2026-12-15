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

// --- Sites sem tema escuro próprio (Etapa 17) ---

// Brilho do que aparece na área da aba: a mediana é o que conta (a média é
// puxada por imagens e anúncios). Captura de tela desenhada num canvas —
// filtro CSS não aparece em getComputedStyle.
async function medianaDoBrilho(app: AppHandle): Promise<number> {
  const shot = await app.page.locator("iframe").first().screenshot();
  return app.page.evaluate(async (base64: string) => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const hist = new Array(256).fill(0);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      hist[Math.round((data[i] + data[i + 1] + data[i + 2]) / 3)]++;
      n++;
    }
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= n / 2) return v;
    }
    return 255;
  }, shot.toString("base64"));
}

// Abre a versão anterior do Cifra Club, que não tem tema escuro próprio.
// Ela só vem na segunda carga: o cookie tabpage é gravado na primeira.
async function abrirVersaoAnterior(app: AppHandle): Promise<Frame> {
  await abrirLink(app, "Cifra Club");
  await frameOf(app, CIFRA);
  await app.page.getByRole("button", { name: "Recarregar aba" }).click();
  const frame = await frameOf(app, CIFRA);
  await expect
    .poll(() => frame.evaluate(() => !!document.querySelector(".cifra_cnt")), { timeout: 30_000 })
    .toBe(true);
  return frame;
}

const temRemendo = (frame: Frame) => frame.evaluate(() => !!document.getElementById("musicalizando-dark"));

test("site sem tema escuro próprio é escurecido pelo app", async ({ app }) => {
  await criarMusica(app, CIFRA);
  const res = await app.api("PUT", "/settings/sites", { cifraClubVersion: "legacy", darkTheme: "on" });
  expect(res.status).toBe(200);
  await app.page.reload();
  await app.page.getByRole("navigation").waitFor();

  const frame = await abrirVersaoAnterior(app);

  // Sem o remendo, a versão anterior fica branca (mediana 255).
  await expect.poll(() => temRemendo(frame), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => medianaDoBrilho(app), { timeout: 30_000 }).toBeLessThanOrEqual(40);
});

test("com o tema desligado, o site sem tema escuro continua claro", async ({ app }) => {
  await criarMusica(app, CIFRA);
  const res = await app.api("PUT", "/settings/sites", { cifraClubVersion: "legacy", darkTheme: "off" });
  expect(res.status).toBe(200);
  await app.page.reload();
  await app.page.getByRole("navigation").waitFor();

  const frame = await abrirVersaoAnterior(app);

  expect(await temRemendo(frame)).toBe(false);
  await expect.poll(() => medianaDoBrilho(app), { timeout: 30_000 }).toBeGreaterThanOrEqual(200);
});

test("site que já tem tema escuro não recebe o remendo", async ({ app }) => {
  await criarMusica(app, CIFRA);
  await setDarkTheme(app, "on"); // versão atual, que tem tema escuro próprio

  await abrirLink(app, "Cifra Club");
  const frame = await frameOf(app, CIFRA);

  // O escuro vem do site, não do app: nada de inverter o que já está escuro.
  await expect
    .poll(() => frame.evaluate(() => getComputedStyle(document.documentElement).colorScheme), { timeout: 30_000 })
    .toBe("dark");
  expect(await temRemendo(frame)).toBe(false);
  await expect.poll(() => medianaDoBrilho(app), { timeout: 30_000 }).toBeLessThanOrEqual(40);
});
