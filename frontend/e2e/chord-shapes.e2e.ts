import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";

// Am7 na forma x02010, montada clicando no diagrama.
async function drawAm7(page: Page) {
  await page.getByRole("button", { name: "Novo shape" }).click();
  const editor = page.getByRole("dialog", { name: "Novo shape" });
  await editor.getByRole("button", { name: "6ª corda: solta/abafada" }).click();
  await editor.getByRole("button", { name: "4ª corda, casa 2", exact: true }).click();
  await editor.getByRole("button", { name: "2ª corda, casa 1", exact: true }).click();
  return editor;
}

const cards = (page: Page) => page.getByRole("region", { name: "Diagramas do acorde" }).locator(".mantine-Card-root");

test("criar um shape clicando no diagrama, com sugestão do nome", async ({ page }) => {
  await page.goto("/#/acordes");
  const editor = await drawAm7(page);

  await expect(editor.getByText(/^Parece: Am7/)).toBeVisible();
  await expect(editor.getByText(/^Parece:/)).toContainText("C6");

  await editor.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Shape salvo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Am7", exact: true, level: 3 })).toBeVisible();
  await expect(cards(page).filter({ hasText: "Meu" })).toHaveCount(1);
});

test("editar e excluir o próprio shape", async ({ page, request }) => {
  await page.goto("/#/acordes");
  const editor = await drawAm7(page);
  await editor.getByRole("button", { name: "Salvar" }).click();
  const own = cards(page).filter({ hasText: "Meu" });
  await expect(own).toHaveCount(1);

  await own.getByRole("button", { name: "Opções do shape" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const edit = page.getByRole("dialog", { name: "Editar shape" });
  await edit.getByRole("button", { name: "1ª corda, casa 3", exact: true }).click();
  await edit.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Shape atualizado")).toBeVisible();

  const saved = await frets(request, "A", "m7");
  expect(saved).toContainEqual([-1, 0, 2, 0, 1, 3]);

  await own.getByRole("button", { name: "Opções do shape" }).click();
  await page.getByRole("menuitem", { name: "Excluir" }).click();
  await page.getByRole("dialog", { name: "Excluir shape" }).getByRole("button", { name: "Excluir" }).click();

  await expect(page.getByText("Shape excluído")).toBeVisible();
  await expect(cards(page).filter({ hasText: "Meu" })).toHaveCount(0);
});

test("favoritar um shape e ver em Só favoritos", async ({ page }) => {
  await page.goto("/#/acordes");
  await expect(page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();

  await cards(page).first().getByRole("button", { name: "Favoritar C" }).click();
  await page.getByRole("switch", { name: "Só favoritos" }).click();

  await expect(page.getByRole("heading", { name: "Favoritos", level: 3 })).toBeVisible();
  const favorite = cards(page).first();
  await expect(favorite.locator("p", { hasText: /^C$/ })).toBeVisible(); // nome do acorde acima do diagrama
  await expect(favorite.getByRole("img", { name: "C" })).toBeVisible();

  await favorite.getByRole("button", { name: "Remover dos favoritos C" }).click();
  await expect(page.getByText("Nenhum favorito ainda")).toBeVisible();
});

async function frets(request: APIRequestContext, root: string, suffix: string): Promise<number[][]> {
  const res = await request.get(`${TEST_SERVER}/api/chords?root=${encodeURIComponent(root)}&suffix=${suffix}`);
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { items: { shapes: { frets: number[] }[] }[] };
  return body.items[0].shapes.map((s) => s.frets);
}

test("esconder uma forma do dicionário e mostrar de novo", async ({ page }) => {
  await page.goto("/#/acordes");
  // count() não espera nada: contado antes de a lista chegar, dava um número
  // errado e o teste falhava às vezes (3 em 5 na 1.14.0). Espera o primeiro
  // cartão e o último diagrama, que vêm na mesma resposta.
  await expect(cards(page).first()).toBeVisible();
  await expect(cards(page).last().getByRole("img").first()).toBeVisible();
  const antes = await cards(page).count();

  await cards(page).first().getByRole("button", { name: "Opções do shape" }).click();
  await page.getByRole("menuitem", { name: "Esconder" }).click();

  await expect(page.getByText("Forma escondida")).toBeVisible();
  await expect(cards(page)).toHaveCount(antes - 1);

  await page.getByRole("switch", { name: "Mostrar escondidas" }).click();
  await expect(cards(page)).toHaveCount(antes);
  const escondida = cards(page).filter({ hasText: "Escondida" });
  await expect(escondida).toHaveCount(1);

  await escondida.getByRole("button", { name: "Opções do shape" }).click();
  await page.getByRole("menuitem", { name: "Mostrar" }).click();
  await expect(cards(page).filter({ hasText: "Escondida" })).toHaveCount(0);
});

test("editar uma forma do dicionário e voltar ao original", async ({ page }) => {
  await page.goto("/#/acordes");
  const primeiro = cards(page).first();
  await expect(primeiro.getByRole("img", { name: "C" })).toHaveAttribute("data-frets", "-1,3,2,0,1,0");

  await primeiro.getByRole("button", { name: "Opções do shape" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const editor = page.getByRole("dialog", { name: "Editar shape" });
  await editor.getByRole("button", { name: "1ª corda, casa 3", exact: true }).click();
  await editor.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Shape atualizado")).toBeVisible();
  await expect(cards(page).filter({ hasText: "Meu" })).toHaveCount(1);

  await cards(page).first().getByRole("button", { name: "Opções do shape" }).click();
  await page.getByRole("menuitem", { name: "Voltar ao original" }).click();
  await page.getByRole("dialog", { name: "Voltar ao original" }).getByRole("button", { name: "Voltar ao original" }).click();

  await expect(page.getByText("Acorde de volta ao original")).toBeVisible();
  await expect(cards(page).filter({ hasText: "Meu" })).toHaveCount(0);
  await expect(cards(page).first().getByRole("img", { name: "C" })).toHaveAttribute("data-frets", "-1,3,2,0,1,0");
});

test("a correção combinada aparece no dicionário", async ({ page }) => {
  // C maior posição 2: 6ª corda solta (035553), decidido com o usuário.
  await page.goto("/#/acordes");
  await expect(cards(page).nth(1).getByRole("img", { name: "C" })).toHaveAttribute("data-frets", "0,3,5,5,5,3");

  // C# maior posição 2: 6ª corda abafada (x46664), para não soar Mi natural.
  await page.goto("/#/acordes?root=C%23&suffix=major");
  await expect(cards(page).nth(1).getByRole("img", { name: "C#" })).toHaveAttribute("data-frets", "-1,4,6,6,6,4");

  // C#aug posição 1: o dicionário trazia x44422 (C# F# B, que não é aumentado).
  await page.goto("/#/acordes?root=C%23&suffix=aug");
  await expect(cards(page).first().getByRole("img", { name: "C#aug" })).toHaveAttribute("data-frets", "-1,4,3,2,2,-1");

  // D maior posição 3: 6ª corda abafada (x57775).
  await page.goto("/#/acordes?root=D&suffix=major");
  await expect(cards(page).nth(2).getByRole("img", { name: "D" })).toHaveAttribute("data-frets", "-1,5,7,7,7,5");
});
