import { test, expect } from "./fixtures";

test("a versão do Cifra Club é uma preferência salva", async ({ page }) => {
  await page.goto("/#/configuracoes");
  const controle = page.getByLabel("Versão do Cifra Club");
  await expect(controle.getByRole("radio", { name: "Versão atual" })).toBeChecked();

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/settings/sites") && r.method() === "PUT"),
    controle.getByText("Versão anterior").click(),
  ]);
  expect(req.postDataJSON()).toEqual({ cifraClubVersion: "legacy" });
  await expect(page.getByText("Versão do Cifra Club salva")).toBeVisible();

  await page.reload();
  await expect(controle.getByRole("radio", { name: "Versão anterior" })).toBeChecked();
});

test("sem canal de depuração, a tela abre normal e registra o aviso", async ({ page }) => {
  const logged = page.waitForRequest((r) => {
    if (!r.url().includes("/api/logs") || r.method() !== "POST") return false;
    const body = r.postDataJSON() as { entries: { event: string }[] };
    return body.entries.some((e) => e.event === "site_cookies.unavailable");
  });

  await page.goto("/#/acordes");

  await expect(page.getByRole("heading", { name: "Acordes" })).toBeVisible();
  await logged;
});
