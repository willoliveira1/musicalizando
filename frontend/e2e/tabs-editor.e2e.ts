import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { TUNING_PRESETS } from "../src/lib/music/tunings";
import { DEFAULT_STAVE_WIDTH, type Stave } from "../src/lib/tab/model";
import { layoutStave, staveLines } from "../src/lib/tab/render";

const editor = (page: Page) => page.getByLabel("Editor de tablatura");
const tabText = (page: Page) => page.getByRole("dialog", { name: "Texto da tablatura" });

async function newTab(page: Page) {
  await page.goto("/#/tabs");
  await page.getByRole("button", { name: "Nova tablatura" }).first().click();
  await expect(page).toHaveURL(/#\/tabs\/\d+$/);
  await expect(editor(page)).toBeFocused();
}

// O exemplo do usuário, digitado só pelo teclado (cada item é uma tecla).
const GOLDEN_KEYS = [
  ["ArrowUp"], // 6ª → 5ª corda (A)
  ["1", "ArrowRight"],
  ["3", "ArrowRight"],
  ["ArrowUp", "ArrowUp", "5", "ArrowRight"], // corda G
  ["ArrowUp", "1", "0", "ArrowRight"], // corda B
  ["ArrowDown", "ArrowDown", "ArrowDown", "1", "2", "ArrowRight"], // volta para A
  ["ArrowUp", "1", "5", "ArrowRight"], // corda D
  ["1", "4", "ArrowRight"],
  ["3", "ArrowRight"],
];

const golden: Stave = {
  columns: [
    ["", "1", "", "", "", ""],
    ["", "3", "", "", "", ""],
    ["", "", "", "5", "", ""],
    ["", "", "", "", "10", ""],
    ["", "12", "", "", "", ""],
    ["", "", "15", "", "", ""],
    ["", "", "14", "", "", ""],
    ["", "", "3", "", "", ""],
  ],
};

test("digitar o exemplo pelo teclado gera o texto esperado", async ({ page }) => {
  await newTab(page);

  for (const group of GOLDEN_KEYS) {
    for (const key of group) {
      await page.keyboard.press(key);
    }
  }

  await page.getByRole("button", { name: "Ver texto" }).click();
  const text = await tabText(page).innerText();
  for (const line of staveLines(layoutStave(golden, TUNING_PRESETS[0].notes, DEFAULT_STAVE_WIDTH))) {
    expect(text).toContain(line);
  }
});

test("técnicas ligam as notas", async ({ page }) => {
  await newTab(page);
  await page.keyboard.press("ArrowUp"); // corda A
  for (const key of ["5", "h", "7", "p", "5"]) {
    await page.keyboard.press(key);
  }

  await page.getByRole("button", { name: "Ver texto" }).click();
  await expect(tabText(page)).toContainText("A|--5h7p5");
});

test("o que foi digitado continua depois de recarregar", async ({ page }) => {
  await newTab(page);
  await page.keyboard.press("7");
  await expect(page.getByText(/^Salvo às/)).toBeVisible();

  await page.reload();

  await page.getByRole("button", { name: "Ver texto" }).click();
  await expect(tabText(page)).toContainText("E|--7--");
});

test("trocar a afinação muda os rótulos e fica salva", async ({ page }) => {
  await newTab(page);
  await page.getByRole("combobox", { name: "Afinação" }).click();
  await page.getByRole("option", { name: /^Drop D/ }).click();

  await expect(editor(page)).toContainText("D|");
  await expect(page.getByText(/^Salvo às/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Afinação" })).toHaveValue(/Drop D/);
});

test("renomear, listar e excluir", async ({ page }) => {
  await newTab(page);
  await page.getByLabel("Título da tablatura").fill("Estudo em Lá");
  await expect(page.getByText(/^Salvo às/)).toBeVisible();

  await page.getByRole("button", { name: "Tablaturas" }).click();
  await expect(page.getByRole("cell", { name: "Estudo em Lá" })).toBeVisible();

  await page.getByRole("cell", { name: "Estudo em Lá" }).click();
  await page.getByRole("button", { name: "Excluir tablatura" }).click();
  await page.getByRole("dialog", { name: "Excluir tablatura" }).getByRole("button", { name: "Excluir" }).click();

  await expect(page.getByText("Nenhuma tablatura ainda")).toBeVisible();
});

test("a tablatura fala em pauta, não em stave", async ({ page }) => {
  await newTab(page);
  await page.keyboard.press("5");

  await expect(editor(page)).toContainText("Pauta 1:");
  await expect(editor(page)).not.toContainText("Stave");

  await page.getByRole("button", { name: "Ver texto" }).click();
  await expect(tabText(page)).toContainText("Pauta 1:");
});

test("com o cursor no fim, o destaque tem só um caractere", async ({ page }) => {
  await newTab(page);
  await page.keyboard.press("5");
  await page.keyboard.press("ArrowRight"); // vai para o fim da pauta

  const destacado = editor(page).locator("[data-cursor=true]");
  await expect(destacado).toHaveCount(1);
  expect((await destacado.innerText()).length).toBe(1);
});

test("dá para digitar o BPM sem ele corrigir a cada tecla", async ({ page }) => {
  await newTab(page);
  const bpm = page.getByLabel("BPM");

  await bpm.fill("");
  await bpm.pressSequentially("140");
  await expect(bpm).toHaveValue("140");

  await page.keyboard.press("Tab");
  await expect(page.getByText(/^Salvo às/)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("BPM")).toHaveValue("140");
});
