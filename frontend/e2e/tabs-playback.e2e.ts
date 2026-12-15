import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";
import { TUNING_PRESETS } from "../src/lib/music/tunings";
import { newDocument, type Stave } from "../src/lib/tab/model";

const STANDARD = TUNING_PRESETS[0].notes;

// O exemplo do usuário: 8 colunas.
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

const editor = (page: Page) => page.getByLabel("Editor de tablatura");
const playingCells = (page: Page) => page.locator("[data-playing=true]");
const scheduledEvents = (page: Page) => page.evaluate(() => window.__musicalizandoAudioEvents?.length ?? 0);

// BPM 120 = 0,25 s por coluna: o exemplo inteiro dura 2 s.
async function openTab(page: Page, request: APIRequestContext) {
  const res = await request.post(`${TEST_SERVER}/api/tabs`, {
    data: {
      title: "Estudo",
      tuning: STANDARD,
      tuningName: "standard",
      bpm: 120,
      content: { ...newDocument(), staves: [golden] },
    },
  });
  expect(res.ok()).toBeTruthy();
  const tab = (await res.json()) as { id: number };
  await page.goto(`/#/tabs/${tab.id}`);
  await expect(editor(page)).toBeFocused();
}

async function clickColumn(page: Page, column: number) {
  await editor(page).locator(`[data-string='0'][data-column='${column}']`).first().click();
}

test("tocar acompanha as colunas e agenda as notas", async ({ page, request }) => {
  await openTab(page, request);

  await page.getByRole("button", { name: "Tocar", exact: true }).click();

  await expect(playingCells(page).first()).toBeVisible();
  expect(await scheduledEvents(page)).toBe(8);

  // O destaque anda pelas colunas e some no fim.
  await expect
    .poll(() => page.locator("[data-playing=true][data-string='0']").first().getAttribute("data-column"))
    .not.toBe("0");
  await expect(playingCells(page)).toHaveCount(0, { timeout: 5000 });
});

test("parar interrompe na hora", async ({ page, request }) => {
  await openTab(page, request);

  await page.getByRole("button", { name: "Tocar", exact: true }).click();
  await expect(playingCells(page).first()).toBeVisible();

  await page.getByRole("button", { name: "Parar" }).click();
  await expect(playingCells(page)).toHaveCount(0);
});

test("a velocidade muda o BPM efetivo", async ({ page, request }) => {
  await openTab(page, request);

  const slider = page.getByRole("slider", { name: "Velocidade" });
  await slider.focus();
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("ArrowLeft");
  }

  await expect(page.getByText("Velocidade: 120 BPM × 50% = 60")).toBeVisible();
});

test("com seleção, toca só o trecho e repete quando pedido", async ({ page, request }) => {
  await openTab(page, request);
  await clickColumn(page, 0);
  await page.keyboard.press("Shift+ArrowRight");

  await page.getByRole("switch", { name: "Repetir seleção" }).click();
  await page.getByRole("button", { name: "Tocar", exact: true }).click();

  // Só as duas colunas selecionadas tocam.
  expect(await scheduledEvents(page)).toBe(2);

  // Depois do fim do trecho, o destaque volta para a primeira coluna.
  await expect
    .poll(() => page.locator("[data-playing=true][data-string='0']").first().getAttribute("data-column"), {
      timeout: 5000,
    })
    .toBe("0");

  await page.getByRole("button", { name: "Parar" }).click();
  await expect(playingCells(page)).toHaveCount(0);
});

test("Ctrl+Enter toca do cursor e para", async ({ page, request }) => {
  await openTab(page, request);
  await clickColumn(page, 6);

  await page.keyboard.press("Control+Enter");
  await expect(playingCells(page).first()).toBeVisible();
  expect(await scheduledEvents(page)).toBe(2); // as duas últimas colunas

  await page.keyboard.press("Control+Enter");
  await expect(playingCells(page)).toHaveCount(0);
});
