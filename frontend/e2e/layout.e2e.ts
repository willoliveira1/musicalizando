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

test("passar o mouse no ícone recolhe e expande a barra lateral", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Minimizar menu" }).hover();
  await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Minimizar menu" })).toHaveCount(0);

  // Tirar o ponteiro de onde o ícone estava é o que um mouse de verdade faz
  // ao ir de um ícone para o outro — e é o que rearma o passar do mouse.
  await page.mouse.move(600, 400);

  await page.getByRole("button", { name: "Expandir menu" }).hover();
  await expect(page.getByRole("button", { name: "Minimizar menu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Expandir menu" })).toHaveCount(0);
});

// A barra troca de largura debaixo do ponteiro: sem o ponteiro sair dali, nem
// o "mouse entrou" do ícone que nasceu no lugar nem o clique que vem logo
// depois podem desfazer a troca.
test("ponteiro parado não fica alternando a barra lateral sozinho", async ({ page }) => {
  await page.goto("/");

  const icone = page.getByRole("button", { name: "Minimizar menu" });
  const caixa = await icone.boundingBox();
  await icone.hover();
  await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();

  // Clica exatamente onde o ícone estava, sem mexer o ponteiro de lugar.
  await page.mouse.click(caixa!.x + caixa!.width / 2, caixa!.y + caixa!.height / 2);

  await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Minimizar menu" })).toHaveCount(0);
});

// O logo é decorativo (alt vazio): o nome do app já está escrito ao lado na
// barra aberta, e na recolhida cada ícone tem o seu tooltip. Com nome
// acessível ele entraria em buscas por imagem de outras telas — foi o que
// aconteceu com o diagrama do acorde "C".
test("o logo aparece na barra lateral aberta e recolhida", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("[data-app-logo]")).toBeVisible();

  await page.getByRole("button", { name: "Minimizar menu" }).click();
  await expect(page.locator("[data-app-logo]")).toBeVisible();
});

// O logo ao lado do título deixou pouca largura: em "lg" o nome quebrava em
// duas linhas dentro dos 220 px da barra.
test("o título da barra lateral cabe em uma linha e não encosta no botão", async ({ page }) => {
  await page.goto("/");

  const titulo = page.getByText("Agrega Músicas", { exact: true });
  const linhas = await titulo.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects().length;
  });
  expect(linhas).toBe(1);

  const texto = (await titulo.boundingBox())!;
  const botao = (await page.getByRole("button", { name: "Minimizar menu" }).boundingBox())!;
  expect(texto.x + texto.width).toBeLessThanOrEqual(botao.x);
});
