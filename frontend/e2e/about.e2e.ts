import { test, expect, TEST_SERVER } from "./fixtures";

// Os créditos das bibliotecas saíram da tela e vivem só no README.
test("Sobre mostra versão e pasta de dados, sem créditos", async ({ page, request }) => {
  const health = await (await request.get(`${TEST_SERVER}/api/health`)).json();

  await page.goto("/#/configuracoes");

  await expect(page.getByText(`Musicalizando, versão ${health.version}`)).toBeVisible();
  await expect(page.getByText(/musicalizando-e2e/)).toBeVisible();
  // O texto "créditos" ainda aparece nas novidades, então quem prova que a
  // lista saiu é o nome de uma das bibliotecas que estavam nela.
  await expect(page.getByText("chords-db")).toHaveCount(0);
});

test("Abrir pasta chama o Explorer pelo backend", async ({ page }) => {
  await page.goto("/#/configuracoes");

  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/desktop/open-data-dir") && r.method() === "POST"),
    page.getByRole("button", { name: "Abrir pasta" }).click(),
  ]);

  expect(request.method()).toBe("POST");
});

// Novidades da versão (Etapa 20): a lista vem do CHANGELOG.md embutido no app.
test("Sobre mostra as novidades da versão instalada e as anteriores", async ({ page, request }) => {
  const health = await (await request.get(`${TEST_SERVER}/api/health`)).json();
  const changelog = await (await request.get(`${TEST_SERVER}/api/changelog`)).json();

  const atual = changelog.items.find((r: { version: string }) => r.version === health.version);
  expect(atual, `a versão ${health.version} precisa estar no CHANGELOG.md`).toBeTruthy();

  await page.goto("/#/configuracoes");
  // exact: a palavra também aparece dentro dos itens das novidades.
  await expect(page.getByText("Novidades", { exact: true })).toBeVisible();

  // O primeiro item da versão instalada aparece sem precisar abrir nada.
  await expect(page.getByText(atual.changes[0], { exact: false })).toBeVisible();

  // As anteriores ficam recolhidas até alguém pedir.
  const anterior = changelog.items.find((r: { version: string }) => r.version !== health.version);
  await expect(page.getByText(anterior.changes[0], { exact: false })).toBeHidden();

  await page.getByRole("button", { name: "Versões anteriores" }).click();
  await expect(page.getByText(`Versão ${anterior.version} — ${anterior.date}`)).toBeVisible();
  await expect(page.getByText(anterior.changes[0], { exact: false })).toBeVisible();
});
