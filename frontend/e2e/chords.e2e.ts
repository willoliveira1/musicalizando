import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const chordTitle = (page: Page, name: string) => page.getByRole("heading", { name, exact: true, level: 3 });

test("sem parâmetros mostra C com os diagramas", async ({ page }) => {
  await page.goto("/#/acordes");

  await expect(chordTitle(page, "C")).toBeVisible();
  await expect(page.getByRole("img", { name: "C" }).first()).toBeVisible();
  await expect(page.getByText("Posição 1", { exact: true })).toBeVisible();
});

test("tônica, atalho de tipo, lista de tipos, busca e voltar/avançar", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(chordTitle(page, "C")).toBeVisible();

  await page.getByLabel("Tônica").getByText("D", { exact: true }).click();
  await expect(chordTitle(page, "D")).toBeVisible();
  await expect(page).toHaveURL(/root=D/);

  // Rótulo do atalho (o input do Chip fica escondido atrás dele).
  await page.locator("label.mantine-Chip-label", { hasText: /^menor$/ }).click();
  await expect(chordTitle(page, "Dm")).toBeVisible();
  await expect(page).toHaveURL(/suffix=minor/);

  await page.getByRole("combobox", { name: "Tipo do acorde" }).click();
  await page.getByRole("combobox", { name: "Tipo do acorde" }).fill("m7b5");
  await page.getByRole("option", { name: "m7b5", exact: true }).click();
  await expect(chordTitle(page, "Dm7b5")).toBeVisible();

  await page.getByRole("combobox", { name: "Buscar acorde" }).fill("Db7");
  await page.getByRole("option", { name: "C#7", exact: true }).click();
  await expect(chordTitle(page, "C#7")).toBeVisible();

  await page.goBack();
  await expect(chordTitle(page, "Dm7b5")).toBeVisible();
  await page.goForward();
  await expect(chordTitle(page, "C#7")).toBeVisible();
});

test("o dicionário usa sustenidos, e a busca aceita a grafia com bemol", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(page.getByLabel("Tônica").getByText("D#", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Tônica").getByText("Eb", { exact: true })).toHaveCount(0);

  await page.getByRole("combobox", { name: "Buscar acorde" }).fill("Ebm");
  await page.getByRole("option", { name: "D#m", exact: true }).click();
  await expect(chordTitle(page, "D#m")).toBeVisible();
  await expect(page).toHaveURL(/root=D%23/);
});

test("o botão ♭ mostra os nomes com bemol, e a escolha fica salva", async ({ page }) => {
  await page.goto("/#/acordes?root=D%23&suffix=minor");
  await expect(chordTitle(page, "D#m")).toBeVisible();

  await page.getByLabel("Grafia").getByText("♭").click();

  await expect(chordTitle(page, "Ebm")).toBeVisible();
  await expect(page.getByLabel("Tônica").getByText("Eb", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Ebm" }).first()).toBeVisible();

  await page.reload();
  await expect(chordTitle(page, "Ebm")).toBeVisible();

  await page.getByLabel("Grafia").getByText("♯").click();
  await expect(chordTitle(page, "D#m")).toBeVisible();
});

test("abrir a URL com root e suffix mostra o acorde", async ({ page }) => {
  await page.goto("/#/acordes?root=A&suffix=minor");
  await expect(chordTitle(page, "Am")).toBeVisible();
});

test("a página não rola; só a área dos diagramas", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(chordTitle(page, "C")).toBeVisible();

  const pageScrolls = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight);
  expect(pageScrolls).toBe(false);
  await expect(page.getByRole("region", { name: "Diagramas do acorde" })).toBeVisible();
});

// Acordes de ukulele (Etapa 22): dicionário próprio, 4 cordas.
test("trocar para ukulele mostra as formas de 4 cordas", async ({ page }) => {
  await page.goto("/#/acordes");
  const primeiroDiagrama = page.locator("svg[data-frets]").first();

  // No violão, a forma tem 6 casas (uma por corda).
  await expect(primeiroDiagrama).toBeVisible();
  const violao = (await primeiroDiagrama.getAttribute("data-frets")) ?? "";
  expect(violao.split(",")).toHaveLength(6);

  await page.getByLabel("Instrumento").getByText("Ukulele").click();

  // No ukulele, 4 casas — e o primeiro C é 0,0,0,3.
  await expect.poll(async () => (await primeiroDiagrama.getAttribute("data-frets"))?.split(",").length).toBe(4);
  expect(await primeiroDiagrama.getAttribute("data-frets")).toBe("0,0,0,3");

  // A escolha sobrevive ao recarregar (fica guardada no navegador).
  await page.reload();
  await expect.poll(async () => (await primeiroDiagrama.getAttribute("data-frets"))?.split(",").length).toBe(4);
});
