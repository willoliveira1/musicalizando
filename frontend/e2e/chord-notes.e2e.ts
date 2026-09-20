import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const combined = (page: Page) => page.getByLabel("Modo de exibição").getByText("Diagrama + notas");
const firstCard = (page: Page) => page.getByRole("region", { name: "Diagramas do acorde" }).locator(".mantine-Card-root").first();

test("o modo combinado mostra as notas do acorde e fica lembrado", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();
  await expect(firstCard(page).getByText(/^Notas:/)).toHaveCount(0);

  await combined(page).click();

  // C maior posição 1 (x32010): notas C, E e G.
  await expect(firstCard(page).getByText("Notas: C · E · G")).toBeVisible();

  await page.reload();
  await expect(firstCard(page).getByText("Notas: C · E · G")).toBeVisible();
});

test("as notas seguem o botão de grafia", async ({ page }) => {
  await page.goto("/#/acordes?root=A%23&suffix=major");
  await combined(page).click();

  await expect(firstCard(page).getByText(/^Notas:/)).toContainText("A#");
  await expect(firstCard(page).getByText(/^Notas:/)).not.toContainText("Bb");

  await page.getByLabel("Grafia").getByText("♭").click();

  await expect(firstCard(page).getByText(/^Notas:/)).toContainText("Bb");
  await expect(firstCard(page).getByText(/^Notas:/)).not.toContainText("A#");
});
