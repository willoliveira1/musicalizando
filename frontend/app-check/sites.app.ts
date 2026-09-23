import type { Page } from "@playwright/test";
import { test, expect, type AppHandle } from "./fixtures";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const YOUTUBE = "https://www.youtube.com/watch?v=6hzrDeceEKc";

async function createWonderwall(app: AppHandle, links: string[]) {
  const res = await app.api("POST", "/songs", {
    title: "Wonderwall",
    artist: "Oasis",
    status: "learning",
    notes: "",
    links: links.map((url) => ({ url })),
  });
  expect(res.status).toBe(201);
  await app.page.reload();
}

async function openLinkOf(page: Page, site: string) {
  await page.locator("table tbody tr").filter({ hasText: "Wonderwall" }).getByRole("button", { name: site }).click();
}

const frame = (page: Page, title: string) => page.frameLocator(`iframe[title="${title}"]`);

async function openBoth(app: AppHandle) {
  await createWonderwall(app, [CIFRA, YOUTUBE]);
  await openLinkOf(app.page, "Cifra Club");
  await expect(frame(app.page, "Wonderwall — Cifra Club").locator("h1").first()).toContainText("Wonderwall");
  await app.page.getByRole("link", { name: "Repertório" }).click();
  await app.page.getByRole("complementary", { name: "Repertório" }).getByRole("button", { name: "YouTube" }).click();
  await expect(frame(app.page, "Wonderwall — YouTube").locator("video")).toBeAttached();
}

// Dá play no botão vermelho do YouTube (clique de verdade = gesto do usuário).
async function play(page: Page) {
  const yt = frame(page, "Wonderwall — YouTube");
  const botao = yt.locator(".ytp-large-play-button");
  await expect
    .poll(
      async () => {
        if (await botao.isVisible().catch(() => false)) {
          await botao.click({ force: true }).catch(() => {});
        } else {
          await yt.locator("#movie_player").click({ force: true }).catch(() => {});
        }
        return yt.locator("video").evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0);
      },
      { timeout: 45_000, intervals: [1000, 2000, 3000] },
    )
    .toBe(true);
}

const videoTime = (page: Page) =>
  frame(page, "Wonderwall — YouTube")
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.currentTime);

test("Cifra Club e YouTube de verdade abrem nas abas", async ({ app }) => {
  await openBoth(app);
  await expect(app.page.getByRole("tab")).toHaveCount(2);
});

test("o vídeo continua tocando com som ao trocar para a aba da cifra", async ({ app }) => {
  await openBoth(app);
  await play(app.page);
  await frame(app.page, "Wonderwall — YouTube")
    .locator("video")
    .evaluate((v: HTMLVideoElement) => {
      v.muted = false;
      v.volume = 0.05;
    });

  await app.page.getByRole("tab", { name: "Wonderwall — Cifra Club" }).click();
  const before = await videoTime(app.page);
  await expect.poll(() => videoTime(app.page)).toBeGreaterThan(before + 1);
  expect(await frame(app.page, "Wonderwall — YouTube").locator("video").evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
});

test("vídeo em tela cheia: o aviso de Esc do Go sai da tela cheia sem fechar a aba", async ({ app }) => {
  await openBoth(app);
  await play(app.page);
  await app.page.keyboard.press("f"); // atalho de tela cheia do YouTube
  await expect.poll(() => app.page.evaluate(() => document.fullscreenElement?.tagName ?? null)).toBe("IFRAME");

  // Mesmo evento que o Go dispara com a tecla física em tela cheia.
  await app.page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("app-shortcut", { detail: { key: "escape", windowFullscreen: true } })),
  );
  await expect.poll(() => app.page.evaluate(() => document.fullscreenElement)).toBeNull();

  // Aviso atrasado, chegando depois do fim da tela cheia: também não fecha.
  await app.page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("app-shortcut", { detail: { key: "escape", windowFullscreen: true } })),
  );
  await expect(app.page.getByRole("tab")).toHaveCount(2);
  await expect(app.page.getByRole("tab", { name: "Wonderwall — YouTube" })).toHaveAttribute("aria-selected", "true");
});

// Desde a Etapa 14 um site que bloqueia abre em janela colada, não mais no aviso.
test("site de verdade que bloqueia ser embutido abre em janela colada", async ({ app }) => {
  await createWonderwall(app, ["https://github.com/oasis"]);
  await openLinkOf(app.page, "Link");

  await expect(app.page.getByRole("tab", { name: "Wonderwall — Link" })).toHaveAttribute("aria-selected", "true");
  await expect(app.page.locator("iframe")).toHaveCount(0);
  await expect.poll(() => app.readLog()).toContain("msg=site_window.show");
});

test("fechar e abrir o app traz as abas de volta, só a ativa carregada", async ({ app }) => {
  await openBoth(app);
  await expect
    .poll(async () => ((await app.api<{ tabs: unknown[] }>("GET", "/ui-state")).body.tabs ?? []).length)
    .toBe(2);

  await app.restart();

  await expect(app.page.getByRole("tab")).toHaveCount(2);
  await expect(app.page.getByRole("tab", { name: "Wonderwall — YouTube" })).toHaveAttribute("aria-selected", "true");
  await expect(app.page.locator('iframe[title="Wonderwall — YouTube"]')).toBeAttached();
  await expect(app.page.locator('iframe[title="Wonderwall — Cifra Club"]')).toHaveCount(0);
});
