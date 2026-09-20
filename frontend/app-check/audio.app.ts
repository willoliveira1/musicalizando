import { test, expect } from "./fixtures";

// No app de verdade o som vem do binário (wails.localhost), sem internet.
test("tocar um acorde usa o som empacotado no app", async ({ app }) => {
  await app.page.getByRole("link", { name: "Acordes" }).click();
  await expect(app.page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();

  const request = app.page.waitForRequest((r) => r.url().includes("/soundfonts/acoustic_guitar_steel-mp3.js"));
  await app.page
    .getByRole("region", { name: "Diagramas do acorde" })
    .locator(".mantine-Card-root")
    .first()
    .getByRole("button", { name: "Tocar C" })
    .click();

  expect((await request).url()).toContain("http://wails.localhost/soundfonts/");
  await expect(app.page.getByText("Não foi possível carregar o som")).toHaveCount(0);
  await expect.poll(() => app.readLog()).toContain("msg=audio.loaded");
});
