import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";
import { TUNING_PRESETS } from "../src/lib/music/tunings";
import { exportFileName } from "../src/lib/tab/export";
import { DEFAULT_STAVE_WIDTH, newDocument, type Stave } from "../src/lib/tab/model";
import { renderTabText } from "../src/lib/tab/render";

const STANDARD = TUNING_PRESETS[0].notes;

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

const USER_TEXT = `Stave 1:

E|------------------------------
B|-----------10-----------------
G|--------5---------------------
D|-------------------15--14--3--
A|--1--3---------12-------------
E|------------------------------
`;

const editor = (page: Page) => page.getByLabel("Editor de tablatura");
const tabText = (page: Page) => page.getByRole("dialog", { name: "Texto da tablatura" });
const selected = (page: Page) => page.locator("[data-selected=true][data-string='5']");

// Cria a tab do exemplo pela API e abre o editor nela.
async function openGoldenTab(page: Page, request: APIRequestContext) {
  const res = await request.post(`${TEST_SERVER}/api/tabs`, {
    data: {
      title: "Estudo",
      tuning: STANDARD,
      tuningName: "standard",
      bpm: 80,
      content: { ...newDocument(), staves: [golden] },
    },
  });
  expect(res.ok()).toBeTruthy();
  const tab = (await res.json()) as { id: number };
  await page.goto(`/#/tabs/${tab.id}`);
  await expect(editor(page)).toBeFocused();
  return tab.id;
}

// Clica na primeira coluna da 6ª corda (linha de baixo).
async function clickFirstColumn(page: Page) {
  await editor(page).locator("[data-string='0'][data-column='0']").first().click();
}

test("selecionar, copiar e colar repete o trecho", async ({ page, request }) => {
  await openGoldenTab(page, request);
  await clickFirstColumn(page);

  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(selected(page)).toHaveCount(3);

  await page.keyboard.press("Control+c");
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("ArrowRight");
  }
  await page.keyboard.press("Control+v");

  const expected = renderTabText(
    { ...newDocument(), staveWidth: DEFAULT_STAVE_WIDTH, staves: [{ columns: [...golden.columns, ...golden.columns.slice(0, 3)] }] },
    STANDARD,
  );
  await page.getByRole("button", { name: "Ver texto" }).click();
  for (const line of expected.split("\n").filter((l) => l.includes("|"))) {
    await expect(tabText(page)).toContainText(line);
  }
});

test("desfazer e refazer", async ({ page, request }) => {
  await openGoldenTab(page, request);
  await clickFirstColumn(page);
  await page.keyboard.press("9");

  await expect(editor(page)).toContainText("E|--9");
  await page.keyboard.press("Control+z");
  await expect(editor(page)).not.toContainText("E|--9");
  await page.keyboard.press("Control+y");
  await expect(editor(page)).toContainText("E|--9");
});

test("recortar move o trecho para outro lugar", async ({ page, request }) => {
  await openGoldenTab(page, request);
  await clickFirstColumn(page);
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Control+x");

  // As duas primeiras colunas (1 e 3 na corda A) saíram do começo.
  await expect(editor(page)).toContainText("A|---------12");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("ArrowRight");
  }
  await page.keyboard.press("Control+v");
  await expect(editor(page)).toContainText("1--3--");
});

test("duplicar repete a seleção logo depois", async ({ page, request }) => {
  await openGoldenTab(page, request);
  await clickFirstColumn(page);
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Control+d");

  await expect(editor(page)).toContainText("A|--1--3--1--3");
});

test("exportar .txt manda o texto para o diálogo do Windows", async ({ page, request }) => {
  await openGoldenTab(page, request);

  const [saveRequest] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/desktop/save-text") && r.method() === "POST"),
    page.getByRole("button", { name: "Exportar .txt" }).click(),
  ]);

  const body = saveRequest.postDataJSON() as { suggestedName: string; content: string };
  expect(body.suggestedName).toBe(exportFileName("Estudo"));
  expect(body.content).toContain("A|--1--3---------12");
  expect(body.content).toContain("(h) Hammer On");
  await expect(page.getByText(/^Salvo em /)).toBeVisible();
});

test("importar ASCII cria uma tablatura com o que foi colado", async ({ page }) => {
  await page.goto("/#/tabs");
  await page.getByRole("button", { name: "Importar ASCII" }).click();

  await page.getByRole("textbox", { name: "Tablatura em texto" }).fill(USER_TEXT);
  await expect(page.getByText("Como vai ficar (1 stave)")).toBeVisible();
  await page.getByRole("button", { name: "Importar", exact: true }).click();

  await expect(page).toHaveURL(/#\/tabs\/\d+$/);
  await expect(editor(page)).toContainText("A|--1--3---------12");
});

test("caracteres desconhecidos viram aviso na pré-visualização", async ({ page }) => {
  await page.goto("/#/tabs");
  await page.getByRole("button", { name: "Importar ASCII" }).click();

  await page.getByRole("textbox", { name: "Tablatura em texto" }).fill(
    ["E|--x--x--", "B|--------", "G|--------", "D|--------", "A|--3-----", "E|--------"].join("\n"),
  );

  await expect(page.getByText(/2 caractere\(s\) não reconhecido/)).toBeVisible();
});
