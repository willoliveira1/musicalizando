import type { Frame } from "@playwright/test";
import { test, expect, type AppHandle } from "./fixtures";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";

// Abre uma aba com o Cifra Club de verdade e devolve o frame do site.
async function openCifra(app: AppHandle): Promise<Frame> {
  const res = await app.api("POST", "/songs", {
    title: "Wonderwall",
    artist: "Oasis",
    status: "learning",
    notes: "",
    links: [{ url: CIFRA }],
  });
  expect(res.status).toBe(201);
  await app.page.reload();

  await app.page
    .locator("table tbody tr")
    .filter({ hasText: "Wonderwall" })
    .getByRole("button", { name: "Cifra Club" })
    .click();

  return frameOf(app, CIFRA);
}

async function frameOf(app: AppHandle, url: string): Promise<Frame> {
  const host = new URL(url).hostname;
  await expect
    .poll(() => app.page.frames().some((f) => f.url().includes(host)), { timeout: 40_000 })
    .toBe(true);
  const frame = app.page.frames().find((f) => f.url().includes(host))!;
  await frame.waitForLoadState("domcontentloaded").catch(() => {});
  return frame;
}

const cookies = (frame: Frame) => frame.evaluate(() => document.cookie);

test("o site embutido grava cookies e eles sobrevivem ao recarregar", async ({ app }) => {
  const frame = await openCifra(app);

  // Sem o remendo, aqui viria 0 — era o problema que o usuário via.
  await expect.poll(async () => (await cookies(frame)).length, { timeout: 30_000 }).toBeGreaterThan(500);
  await expect.poll(() => app.readLog()).toContain("msg=site_cookies.installed");

  // Uma preferência gravada pelo próprio site (o aviso de cookies usa o mesmo
  // mecanismo) precisa continuar lá depois de recarregar a aba.
  const antes = await frame.evaluate(() => {
    document.cookie = "musicalizando_teste=1; path=/; domain=.cifraclub.com.br; max-age=3600";
    return document.cookie;
  });
  expect(antes).toContain("musicalizando_teste=1");

  await app.page.getByRole("button", { name: "Recarregar aba" }).click();
  const recarregado = await frameOf(app, CIFRA);
  await expect.poll(async () => await cookies(recarregado), { timeout: 30_000 }).toContain("musicalizando_teste=1");
});

test("a versão anterior do Cifra Club vem do servidor", async ({ app }) => {
  expect((await app.api("PUT", "/settings/sites", { cifraClubVersion: "legacy" })).status).toBe(200);
  await app.page.reload();

  const frame = await openCifra(app);

  await expect.poll(async () => await cookies(frame), { timeout: 30_000 }).toContain("tabpage=default");

  await app.page.getByRole("button", { name: "Recarregar aba" }).click();
  const recarregado = await frameOf(app, CIFRA);
  await expect
    .poll(() => recarregado.evaluate(() => !!document.querySelector(".cifra_cnt")), { timeout: 30_000 })
    .toBe(true);
});
