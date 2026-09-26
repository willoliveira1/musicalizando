import { test, expect } from "./fixtures";

test("a versão do Cifra Club é uma preferência salva", async ({ page }) => {
  await page.goto("/#/configuracoes");
  const controle = page.getByLabel("Versão do Cifra Club");
  await expect(controle.getByRole("radio", { name: "Versão atual" })).toBeChecked();

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/settings/sites") && r.method() === "PUT"),
    controle.getByText("Versão anterior").click(),
  ]);
  expect(req.postDataJSON()).toEqual({ cifraClubVersion: "legacy", darkTheme: "off" });
  await expect(page.getByText("Versão do Cifra Club salva")).toBeVisible();

  await page.reload();
  await expect(controle.getByRole("radio", { name: "Versão anterior" })).toBeChecked();
});

test("sem canal de depuração, a tela abre normal e registra os avisos", async ({ page }) => {
  const aviso = (event: string) =>
    page.waitForRequest((r) => {
      if (!r.url().includes("/api/logs") || r.method() !== "POST") return false;
      const body = r.postDataJSON() as { entries: { event: string }[] };
      return body.entries.some((e) => e.event === event);
    });
  const cookies = aviso("site_cookies.unavailable");
  const tema = aviso("site_theme.unavailable");

  await page.goto("/#/acordes");

  await expect(page.getByRole("heading", { name: "Acordes" })).toBeVisible();
  await cookies;
  await tema;
});

// Tema escuro nos sites (Etapa 16): é preferência salva, no mesmo PUT.
test("o tema escuro dos sites é uma preferência salva", async ({ page }) => {
  await page.goto("/#/configuracoes");
  const chave = page.getByLabel("Forçar tema escuro nos sites");
  await expect(chave).not.toBeChecked();

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/settings/sites") && r.method() === "PUT"),
    chave.click(),
  ]);
  expect(req.postDataJSON()).toEqual({ cifraClubVersion: "current", darkTheme: "on" });
  await expect(page.getByText("Tema escuro ligado")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Forçar tema escuro nos sites")).toBeChecked();
});
