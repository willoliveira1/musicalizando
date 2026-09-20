import { test, expect, TEST_SERVER } from "./fixtures";

test("Sobre mostra versão, pasta de dados e créditos", async ({ page, request }) => {
  const health = await (await request.get(`${TEST_SERVER}/api/health`)).json();

  await page.goto("/#/configuracoes");

  await expect(page.getByText(`Agrega Músicas, versão ${health.version}`)).toBeVisible();
  await expect(page.getByText(/agrega-e2e/)).toBeVisible();
  for (const credit of ["chords-db", "FluidR3_GM", "Wails", "Mantine"]) {
    await expect(page.getByText(credit, { exact: false }).first()).toBeVisible();
  }
});

test("Abrir pasta chama o Explorer pelo backend", async ({ page }) => {
  await page.goto("/#/configuracoes");

  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/desktop/open-data-dir") && r.method() === "POST"),
    page.getByRole("button", { name: "Abrir pasta" }).click(),
  ]);

  expect(request.method()).toBe("POST");
});
