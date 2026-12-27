import { test, expect, TEST_SERVER } from "./fixtures";

// Zoom por site (Etapa 24).

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const YOUTUBE = "https://www.youtube.com/watch?v=6hzrDeceEKc";

async function abrirAba(page: import("@playwright/test").Page, request: import("@playwright/test").APIRequestContext) {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "learning",
      genre: "",
      notes: "",
      links: [{ url: CIFRA }, { url: YOUTUBE }],
    },
  });
  expect(res.ok()).toBeTruthy();
  await page.goto("/");
  // Espera a aba ficar gravada (o estado das abas sai 300 ms depois da
  // mudança): um teste que recarrega a página logo depois perdia a aba.
  await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().includes("/api/ui-state") &&
        r.request().method() === "PUT" &&
        r.request().postDataJSON().tabs.length === 1,
    ),
    page.locator("table tbody tr").getByRole("button", { name: "Cifra Club" }).click(),
  ]);
  // Esperar a aba ficar selecionada (a tela da aba no ar), senão um atalho
  // disparado em seguida chega antes da rota #/aba e não faz nada.
  await expect(page.getByRole("tab", { name: /Cifra Club/ })).toHaveAttribute("aria-selected", "true");
}

const zoomDoRotulo = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: /^Zoom do site:/ });

test("os botões mudam o zoom do site e a escolha fica guardada", async ({ page, request }) => {
  await abrirAba(page, request);
  await expect(zoomDoRotulo(page)).toHaveText("100%");

  // A resposta, não só o pedido: o rótulo muda na hora (sem esperar o
  // servidor), e recarregar antes de o servidor gravar perderia o zoom.
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/settings/site-zoom") && r.request().method() === "PUT"),
    page.getByRole("button", { name: "Aumentar o zoom" }).click(),
  ]);
  expect(res.request().postDataJSON()).toEqual({ items: { "www.cifraclub.com.br": 1.1 } });
  expect(res.ok()).toBeTruthy();
  await expect(zoomDoRotulo(page)).toHaveText("110%");

  // O iframe do site recebe o zoom.
  await expect
    .poll(() => page.locator("iframe").first().evaluate((el) => getComputedStyle(el).zoom))
    .toBe("1.1");

  // A escolha sobrevive ao recarregar.
  await page.reload();
  await expect(zoomDoRotulo(page)).toHaveText("110%");
});

test("cada site guarda o seu zoom", async ({ page, request }) => {
  await abrirAba(page, request);

  // Abre também o YouTube, pela gaveta, para ter dois sites na mesa.
  await page.getByRole("link", { name: "Repertório" }).click();
  await page.getByRole("complementary", { name: "Repertório" }).getByRole("button", { name: "YouTube" }).click();
  await page.getByRole("tab", { name: /Cifra Club/ }).click();

  await page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await expect(zoomDoRotulo(page)).toHaveText("125%");

  // Trocar para a aba do YouTube: ele continua em 100%.
  await page.getByRole("tab", { name: /YouTube/ }).click();
  await expect(zoomDoRotulo(page)).toHaveText("100%");

  // E voltar para a cifra traz o zoom dela de volta.
  await page.getByRole("tab", { name: /Cifra Club/ }).click();
  await expect(zoomDoRotulo(page)).toHaveText("125%");
});

test("clicar na porcentagem volta ao tamanho normal", async ({ page, request }) => {
  await abrirAba(page, request);
  await page.getByRole("button", { name: "Aumentar o zoom" }).click();
  await expect(zoomDoRotulo(page)).toHaveText("110%");

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/settings/site-zoom") && r.method() === "PUT"),
    zoomDoRotulo(page).click(),
  ]);
  // Voltar a 100% tira o site do mapa, em vez de guardar 1.
  expect(req.postDataJSON()).toEqual({ items: {} });
  await expect(zoomDoRotulo(page)).toHaveText("100%");
});

test("Ctrl+= e Ctrl+- mudam o zoom pelo teclado", async ({ page, request }) => {
  await abrirAba(page, request);

  await page.keyboard.press("Control+=");
  await expect(zoomDoRotulo(page)).toHaveText("110%");

  await page.keyboard.press("Control+-");
  await expect(zoomDoRotulo(page)).toHaveText("100%");
});

test("fora da aba, o zoom não tem o que mexer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Aumentar o zoom" })).toBeHidden();
});
