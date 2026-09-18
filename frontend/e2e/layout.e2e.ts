import { test, expect, TEST_SERVER } from "./fixtures";

test("navega entre as páginas pelo menu lateral", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();
  await expect(page.getByText(/^v\d+\.\d+\.\d+ · API ok$/)).toBeVisible();

  const pages: { label: string; hash: string; heading: string }[] = [
    { label: "Acordes", hash: "#/acordes", heading: "Acordes" },
    { label: "Tablaturas", hash: "#/tabs", heading: "Tablaturas" },
    { label: "Configurações", hash: "#/configuracoes", heading: "Configurações" },
    { label: "Repertório", hash: "#/", heading: "Repertório" },
  ];

  for (const { label, hash, heading } of pages) {
    const link = page.getByRole("link", { name: label });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${hash.replace("/", "\\/")}$`));
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(link).toHaveAttribute("data-active", "true");
  }
});

test("volta para a página anterior com o botão voltar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Acordes" }).click();
  await expect(page).toHaveURL(/#\/acordes$/);

  await page.goBack();

  await expect(page).toHaveURL(/\/(#\/)?$/);
  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();
});

test("mostra API offline quando o backend não responde", async ({ page }) => {
  await page.route("**/api/health", (route) => route.abort());
  await page.goto("/");

  await expect(page.getByText("API offline")).toBeVisible();
});

const isApiUrl = (url: URL) => url.pathname.startsWith("/api/");

test("minimizar o menu deixa só os ícones, que continuam navegando", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Minimizar menu" }).click();

  await expect(page.getByText("Agrega Músicas")).toBeHidden();
  await expect(page.getByText("Acordes", { exact: true })).toBeHidden();

  const link = page.getByRole("link", { name: "Acordes" });
  await link.hover();
  await expect(page.getByRole("tooltip", { name: "Acordes" })).toBeVisible();

  await link.click();
  await expect(page).toHaveURL(/#\/acordes$/);
  await expect(link).toHaveAttribute("data-active", "true");
});

test("o menu minimizado é lembrado ao recarregar", async ({ page }) => {
  await page.goto("/");

  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/ui-state") && r.request().method() === "PUT" && r.request().postDataJSON().sidebarCollapsed === true,
    ),
    page.getByRole("button", { name: "Minimizar menu" }).click(),
  ]);
  await page.reload();
  await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();

  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/ui-state") && r.request().method() === "PUT" && r.request().postDataJSON().sidebarCollapsed === false,
    ),
    page.getByRole("button", { name: "Expandir menu" }).click(),
  ]);
  await expect(page.getByText("Acordes", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Minimizar menu" })).toBeVisible();
});

test("com o menu minimizado, a API fora do ar aparece como ícone", async ({ request, page }) => {
  const res = await request.put(`${TEST_SERVER}/api/ui-state`, {
    data: { sidebarCollapsed: true, tabs: [], activeUrl: "" },
  });
  expect(res.ok()).toBeTruthy();
  await page.route("**/api/health", (route) => route.abort());

  await page.goto("/");

  await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();
  await expect(page.getByLabel("API offline")).toBeVisible();
});

test("com toda a API fora do ar, o layout abre com o menu completo", async ({ page }) => {
  await page.route(isApiUrl, (route) => route.abort());

  await page.goto("/");

  await expect(page.getByRole("button", { name: "Minimizar menu" })).toBeVisible();
  await expect(page.getByText("API offline")).toBeVisible();
});
