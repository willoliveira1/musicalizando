import { test, expect } from "./fixtures";

const UG = "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144";

// No app de verdade, o Ultimate Guitar abre numa janela nativa colada à área
// da aba (ele proíbe ser embutido). Aqui conferimos que a janela existe mesmo,
// que esconder e mostrar não recarrega o site e que o log registra as duas
// coisas.
test("Ultimate Guitar abre em janela colada e não recarrega ao esconder", async ({ app }) => {
  const created = await app.api("POST", "/songs", {
    title: "Wonderwall",
    artist: "Oasis",
    status: "learning",
    notes: "",
    links: [{ url: UG }],
  });
  expect(created.status).toBe(201);
  await app.page.reload();

  await app.page
    .locator("table tbody tr")
    .filter({ hasText: "Wonderwall" })
    .getByRole("button", { name: "Ultimate Guitar" })
    .click();

  // A janela do site é outra página do mesmo app: o CDP enxerga as duas.
  const context = app.page.context();
  const site = await expect
    .poll(() => context.pages().find((p) => p.url().includes("ultimate-guitar")) !== undefined, { timeout: 30000 })
    .toBe(true)
    .then(() => context.pages().find((p) => p.url().includes("ultimate-guitar"))!);

  await site.waitForLoadState("domcontentloaded");
  await site.evaluate(() => {
    window.name = "marca-da-janela";
  });

  // Abrir e fechar a gaveta esconde e mostra a janela.
  await app.page.getByRole("link", { name: "Repertório" }).click();
  await expect(app.page.getByRole("complementary", { name: "Repertório" })).toBeVisible();
  await app.page.getByRole("complementary", { name: "Repertório" }).getByRole("button", { name: "Fechar lista" }).click();

  await expect.poll(() => site.evaluate(() => window.name)).toBe("marca-da-janela");
  await expect.poll(() => app.readLog()).toContain("msg=site_window.hide");
  expect(app.readLog()).toContain("msg=site_window.show");
});
