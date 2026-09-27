import { test, expect, TEST_SERVER } from "./fixtures";

// Menu lateral configurável (Etapa 21).

const menu = (page: import("@playwright/test").Page) => page.getByRole("navigation");
const itens = (page: import("@playwright/test").Page) => menu(page).getByRole("link");

test("esconder uma tela tira o item do menu, e a rota continua abrindo", async ({ page }) => {
  await page.goto("/#/configuracoes");
  await expect(menu(page).getByRole("link", { name: "Tablaturas" })).toBeVisible();

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/settings/sidebar") && r.method() === "PUT"),
    page.getByRole("switch", { name: "Tablaturas" }).click(),
  ]);
  expect(req.postDataJSON().items).toContainEqual({ id: "tabs", hidden: true });

  await expect(menu(page).getByRole("link", { name: "Tablaturas" })).toBeHidden();
  // Repertório e Acordes continuam, e Configurações nunca sai.
  await expect(menu(page).getByRole("link", { name: "Repertório" })).toBeVisible();
  await expect(menu(page).getByRole("link", { name: "Configurações" })).toBeVisible();

  // Esconder é sobre o menu, não sobre o recurso: a tela continua acessível.
  await page.goto("/#/tabs");
  await expect(page.getByRole("heading", { name: "Tablaturas" })).toBeVisible();

  // E a escolha sobrevive ao recarregar.
  await page.reload();
  await expect(menu(page).getByRole("link", { name: "Tablaturas" })).toBeHidden();
});

test("arrastar um item troca a ordem do menu e ela sobrevive ao recarregar", async ({ page }) => {
  await page.goto("/");
  await expect(itens(page)).toHaveText(["Repertório", "Acordes", "Tablaturas", "Configurações"]);

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/settings/sidebar") && r.method() === "PUT"),
    page.dragAndDrop('[data-sidebar-item="chords"]', '[data-sidebar-item="repertoire"]'),
  ]);
  expect(req.postDataJSON().items.map((i: { id: string }) => i.id)).toEqual(["chords", "repertoire", "tabs"]);

  await expect(itens(page)).toHaveText(["Acordes", "Repertório", "Tablaturas", "Configurações"]);

  await page.reload();
  await expect(itens(page)).toHaveText(["Acordes", "Repertório", "Tablaturas", "Configurações"]);
});

test("a ordem e as escondidas valem também no menu recolhido", async ({ page, request }) => {
  const res = await request.put(`${TEST_SERVER}/api/settings/sidebar`, {
    data: { items: [{ id: "tabs", hidden: false }, { id: "repertoire", hidden: true }, { id: "chords", hidden: false }] },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("button", { name: "Minimizar menu" }).click();

  const icones = menu(page).getByRole("link");
  await expect(icones).toHaveCount(3); // Tablaturas, Acordes e Configurações
  await expect(icones.first()).toHaveAttribute("aria-label", "Tablaturas");
  await expect(icones.last()).toHaveAttribute("aria-label", "Configurações");
});
