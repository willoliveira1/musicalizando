import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const SOUNDFONT = "/soundfonts/acoustic_guitar_steel-mp3.js";
const cards = (page: Page) => page.getByRole("region", { name: "Diagramas do acorde" }).locator(".mantine-Card-root");

test("tocar um acorde carrega o som que vem junto com o app", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();

  const request = page.waitForRequest((r) => r.url().includes(SOUNDFONT));
  await cards(page).first().getByRole("button", { name: "Tocar C" }).click();

  // O arquivo vem da própria origem do app: nada é buscado na internet.
  expect(new URL((await request).url()).origin).toBe(new URL(page.url()).origin);
  await expect(page.getByText("Não foi possível carregar o som")).toHaveCount(0);
});

test("se o som não carregar, aparece o aviso e a tela continua", async ({ page }) => {
  await page.route(`**${SOUNDFONT}`, (route) => route.abort());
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
