import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { TUNING_PRESETS } from "../src/lib/music/tunings";
import { DEFAULT_STAVE_WIDTH, type Stave } from "../src/lib/tab/model";
import { layoutStave, staveLines } from "../src/lib/tab/render";

const editor = (page: Page) => page.getByLabel("Editor de tablatura");
const tabText = (page: Page) => page.getByRole("dialog", { name: "Texto da tablatura" });

// "Nova tablatura" abre o menu de instrumentos (Etapa 22).
async function newTab(page: Page, instrumento = "Violão / Guitarra") {
  await page.goto("/#/tabs");
  await page.getByRole("button", { name: "Nova tablatura" }).first().click();
  // Espera o menu abrir de fato: clicar durante a transição perde o clique.
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitem", { name: instrumento }).click();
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

// --- Baixo e ukulele (Etapa 22) ---

test("tablatura de baixo tem 4 linhas e usa o som do baixo", async ({ page }) => {
  await newTab(page, "Baixo");

  // Afinação de baixo, já escolhida com o instrumento.
  await expect(page.getByRole("combobox", { name: "Instrumento" })).toHaveValue("Baixo");
  await expect(page.getByRole("combobox", { name: "Afinação" })).toHaveValue("Padrão (E A D G)");

  await page.keyboard.press("5");
  await page.getByRole("button", { name: "Ver texto" }).click();
  const texto = await tabText(page).innerText();
  const linhas = texto.split("\n").filter((l) => l.includes("|"));
  expect(linhas).toHaveLength(4);
  expect(linhas[3]).toContain("5"); // E1, a mais grave

  await page.keyboard.press("Escape");

  // Tocar pede o som de baixo, não o do violão.
  await page.getByRole("button", { name: "Tocar", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__musicalizandoAudioInstrument))
    .toBe("bass");
});

test("trocar de violão para baixo avisa que notas serão perdidas", async ({ page }) => {
  await newTab(page);

  // Uma nota na 1ª corda (a que some ao virar baixo).
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowUp");
  await page.keyboard.press("7");

  await page.getByRole("combobox", { name: "Instrumento" }).click();
  await page.getByRole("option", { name: "Baixo" }).click();

  const aviso = page.getByRole("dialog", { name: "Trocar de instrumento" });
  await expect(aviso).toBeVisible();
  await aviso.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("combobox", { name: "Instrumento" })).toHaveValue("Violão / Guitarra");

  // Confirmando, a tablatura passa a ter 4 cordas.
  await page.getByRole("combobox", { name: "Instrumento" }).click();
  await page.getByRole("option", { name: "Baixo" }).click();
  await page.getByRole("button", { name: "Trocar e perder as notas" }).click();
  await expect(page.getByRole("combobox", { name: "Instrumento" })).toHaveValue("Baixo");

  await page.getByRole("button", { name: "Ver texto" }).click();
  const texto = await tabText(page).innerText();
  expect(texto.split("\n").filter((l) => l.includes("|"))).toHaveLength(4);
});

// --- Cursor e cliques na pauta (Etapa 23) ---

// O pedaço da linha que está destacado como cursor.
const cursorInfo = (page: Page) =>
  page.evaluate(() => {
    const atual = document.querySelector("[data-cursor]");
    const anterior = atual?.previousElementSibling;
    return {
      texto: atual?.textContent ?? null,
      tipo: atual?.getAttribute("data-kind") ?? null,
      coluna: atual?.getAttribute("data-column"),
      corda: atual?.getAttribute("data-string"),
      antes: anterior?.textContent ?? null,
    };
  });

test("no fim da pauta, o cursor fica onde a próxima nota vai cair", async ({ page }) => {
  await newTab(page);
  // Digitar mantém o cursor na casa (dá para completar "12"); avançar leva ao fim.
  await page.keyboard.press("5");
  await page.keyboard.press("ArrowRight");

  // Depois do 5 vêm os dois traços de separador e só então o cursor: é ali que
  // a próxima nota aparece ao digitar.
  expect(await cursorInfo(page)).toMatchObject({ texto: "-", tipo: "end", antes: "--" });
});

test("clicar nos traços antes da nota leva o cursor àquela coluna", async ({ page }) => {
  await newTab(page);
  for (const tecla of ["1", "ArrowRight", "2", "ArrowRight", "3"]) {
    await page.keyboard.press(tecla);
  }

  // O separador da coluna 1 fica na mesma corda do cursor (6ª, índice 0).
  await page.locator('[data-string="0"][data-kind="sep"][data-column="1"]').click();
  expect(await cursorInfo(page)).toMatchObject({ tipo: "cell", coluna: "1", corda: "0" });
});

test("clicar no vazio da pauta leva o cursor ao fim dela", async ({ page }) => {
  await newTab(page);
  for (const tecla of ["1", "ArrowRight", "2"]) {
    await page.keyboard.press(tecla);
  }

  // Volta para o começo e clica no preenchimento, lá na direita.
  await page.locator('[data-string="0"][data-kind="cell"][data-column="0"]').click();
  await page.locator('[data-string="0"][data-kind="pad"]').first().click();

  expect(await cursorInfo(page)).toMatchObject({ tipo: "end", antes: "--" });
});

test("as mesmas regras valem ao clicar em outra pauta", async ({ page }) => {
  await newTab(page);
  await page.keyboard.press("7");
  await page.getByRole("button", { name: "Pauta", exact: true }).click(); // + Pauta

  // O cursor está na pauta 2; clicar no vazio da pauta 1 volta para ela.
  const pauta1 = page.locator("[data-kind]").first();
  await expect(pauta1).toBeVisible();
  await page.locator('[data-string="0"][data-kind="pad"]').first().click();
  expect(await cursorInfo(page)).toMatchObject({ tipo: "end" });

  // E clicar na nota da pauta 1 leva o cursor até ela.
  await page.locator('[data-string="0"][data-kind="cell"][data-column="0"]').first().click();
  expect(await cursorInfo(page)).toMatchObject({ tipo: "cell", coluna: "0" });
});
