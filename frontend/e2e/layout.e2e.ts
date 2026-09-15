import { test, expect } from "./fixtures";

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
