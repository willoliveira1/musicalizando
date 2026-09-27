import type { Page, Request } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";

const tabsCard = (page: Page) => page.locator(".mantine-Card-root").filter({ has: page.getByRole("heading", { name: "Abas" }) });
const maxOpen = (page: Page) => page.getByLabel("Máximo de abas abertas");
const maxLoaded = (page: Page) => page.getByLabel("Máximo de abas carregadas");
const unlimited = (page: Page) => page.getByRole("switch", { name: "Sem limite" });

const isLimitsPut = (r: Request) => r.url().includes("/api/settings/tabs") && r.method() === "PUT";

// Guarda todos os PUTs de limites feitos pela página.
function recordPuts(page: Page) {
  const puts: unknown[] = [];
  page.on("request", (r) => {
    if (isLimitsPut(r)) puts.push(r.postDataJSON());
  });
  return puts;
}

async function openSettings(page: Page) {
  await page.goto("/#/configuracoes");
  await expect(maxOpen(page)).toHaveValue("10");
}

test("sem nada salvo mostra 10 e 5, com Menu lateral acima e Sobre abaixo", async ({ page }) => {
  await openSettings(page);

  await expect(maxLoaded(page)).toHaveValue("5");
  await expect(unlimited(page)).not.toBeChecked();

  const headings = page.getByRole("heading", { level: 3 });
  await expect(headings).toHaveText(["Menu lateral", "Sites", "Abas", "Backup", "Sobre"]);
});

test("ligar Sem limite desabilita o número e salva maxOpen null", async ({ page }) => {
  await openSettings(page);

  const [req] = await Promise.all([page.waitForRequest(isLimitsPut), unlimited(page).click()]);
  expect(req.postDataJSON()).toEqual({ maxOpen: null, maxLoaded: 5 });
  await expect(maxOpen(page)).toBeDisabled();
});

test("carregadas só salva ao sair do campo, uma vez, e continua após recarregar", async ({ page }) => {
  await openSettings(page);
  const puts = recordPuts(page);

  await maxLoaded(page).fill("3");
  await expect(maxLoaded(page)).toBeFocused();
  expect(puts).toEqual([]);

  const [req] = await Promise.all([page.waitForRequest(isLimitsPut), page.keyboard.press("Tab")]);
  expect(req.postDataJSON()).toEqual({ maxOpen: 10, maxLoaded: 3 });
  await expect(page.getByText("Limites de abas salvos")).toBeVisible();
  expect(puts).toHaveLength(1);
  // A notificação fica abaixo da altura da barra de abas (40px) e some sozinha.
  const box = await page.getByText("Limites de abas salvos").boundingBox();
  expect(box!.y).toBeGreaterThan(40);
  await expect(page.getByText("Limites de abas salvos")).toBeHidden({ timeout: 4000 });

  await page.reload();
  await expect(maxLoaded(page)).toHaveValue("3");
});

test("Enter em abertas salva", async ({ page }) => {
  await openSettings(page);

  await maxOpen(page).fill("7");
  const [req] = await Promise.all([page.waitForRequest(isLimitsPut), page.keyboard.press("Enter")]);
  expect(req.postDataJSON()).toEqual({ maxOpen: 7, maxLoaded: 5 });
});

test("baixar abertas abaixo de carregadas baixa carregadas junto", async ({ page }) => {
  await openSettings(page);

  await maxOpen(page).fill("2");
  const [req] = await Promise.all([page.waitForRequest(isLimitsPut), page.keyboard.press("Tab")]);
  expect(req.postDataJSON()).toEqual({ maxOpen: 2, maxLoaded: 2 });
  await expect(maxLoaded(page)).toHaveValue("2");
});

test("entrar e sair do campo sem mudar nada não salva", async ({ page, request }) => {
  await openSettings(page);
  const puts = recordPuts(page);

  await maxOpen(page).click();
  await page.keyboard.press("Tab");
  await maxLoaded(page).click();
  await page.keyboard.press("Tab");

  // Confirma que nada ficou pendente: o servidor continua com o padrão.
  const res = await request.get(`${TEST_SERVER}/api/settings/tabs`);
  expect(await res.json()).toEqual({ maxOpen: 10, maxLoaded: 5 });
  expect(puts).toEqual([]);
  await expect(page.getByText("Limites de abas salvos")).toHaveCount(0);
});

test("apagar abertas mostra erro no campo e não salva", async ({ page }) => {
  await openSettings(page);
  const puts = recordPuts(page);

  await maxOpen(page).fill("");
  await page.keyboard.press("Tab");

  await expect(tabsCard(page).getByText("Informe um número inteiro de 1 a 100")).toBeVisible();
  expect(puts).toEqual([]);
});
