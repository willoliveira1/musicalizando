import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

// Nos testes o áudio é de mentira (ver src/lib/audio/fakeAudio.ts): ele só
// registra o que seria tocado. Que o som de verdade vem dentro do app é
// conferido em app-check/audio.app.ts.
const cards = (page: Page) => page.getByRole("region", { name: "Diagramas do acorde" }).locator(".mantine-Card-root");
const scheduled = (page: Page) => page.evaluate(() => window.__musicalizandoAudioEvents ?? []);

test("tocar um acorde agenda as notas do shape", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();

  await cards(page).first().getByRole("button", { name: "Tocar C" }).click();

  // C maior x32010: cinco cordas soam, quase juntas (batida).
  await expect.poll(async () => (await scheduled(page)).length).toBe(5);
  const events = await scheduled(page);
  expect(events.map((e) => e.midi)).toEqual([48, 52, 55, 60, 64]);
  expect(events[1].time).toBeGreaterThan(events[0].time);
  await expect(page.getByText("Não foi possível carregar o som")).toHaveCount(0);
});

test("o arpejo espalha as notas no tempo", async ({ page }) => {
  await page.goto("/#/acordes");
  await page.getByLabel("Modo de tocar").getByText("Arpejo").click();

  await cards(page).first().getByRole("button", { name: "Tocar C" }).click();

  const events = await scheduled(page);
  expect(events[1].time - events[0].time).toBeCloseTo(0.35, 2);
});

test("se o som não carregar, aparece o aviso e a tela continua", async ({ page }) => {
  await page.addInitScript(() => {
    window.__musicalizandoAudioFail = true;
  });
  await page.goto("/#/acordes");

  await cards(page).first().getByRole("button", { name: "Tocar C" }).click();

  await expect(page.getByText("Não foi possível carregar o som")).toBeVisible();
  await expect(page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();
});

test("o modo de tocar fica lembrado", async ({ page }) => {
  await page.goto("/#/acordes");
  await page.getByLabel("Modo de tocar").getByText("Arpejo").click();

  await page.reload();

  await expect(page.getByLabel("Modo de tocar").getByRole("radio", { name: "Arpejo" })).toBeChecked();
});
