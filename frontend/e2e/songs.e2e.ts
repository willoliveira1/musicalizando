import { test, expect, TEST_SERVER } from "./fixtures";

test("sem músicas mostra estado vazio e abre o modal com foco no link", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("Nenhuma música ainda")).toBeVisible();

  await page.getByRole("button", { name: "Cadastrar a primeira" }).click();

  await expect(page.getByRole("dialog", { name: "Nova música" })).toBeVisible();
  await expect(page.getByLabel("Link", { exact: true })).toBeFocused();
});

test("colar link do Cifra Club preenche nome e artista automaticamente", async ({ page }) => {
  await page.route("**/api/link-info**", (route) =>
    route.fulfill({ json: { provider: "cifraclub", title: "Wonderwall", artist: "Oasis" } }),
  );

  await page.goto("/");
  await page.getByRole("button", { name: "Nova música" }).click();

  await page.getByLabel("Link", { exact: true }).fill("https://www.cifraclub.com.br/oasis/wonderwall/");
  await page.keyboard.press("Tab");

  await expect(page.getByLabel("Nome")).toHaveValue("Wonderwall");
  await expect(page.getByLabel("Artista")).toHaveValue("Oasis");

  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Música salva")).toBeVisible();

  const row = page.locator("table tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row.getByText("Wonderwall")).toBeVisible();
  await expect(row.getByText("Oasis")).toBeVisible();
  await expect(row.getByText("Aprendendo")).toBeVisible();
  await expect(row.getByRole("button", { name: "Cifra Club" })).toBeVisible();
});

test("nome digitado antes do link é preservado; só o artista é preenchido", async ({ page }) => {
  await page.route("**/api/link-info**", (route) =>
    route.fulfill({ json: { provider: "cifraclub", title: "Wonderwall", artist: "Oasis" } }),
  );

  await page.goto("/");
  await page.getByRole("button", { name: "Nova música" }).click();

  await page.getByLabel("Nome").fill("Minha versão");
  await page.getByLabel("Link", { exact: true }).fill("https://www.cifraclub.com.br/oasis/wonderwall/");
  await page.keyboard.press("Tab");

  await expect(page.getByLabel("Artista")).toHaveValue("Oasis");
  await expect(page.getByLabel("Nome")).toHaveValue("Minha versão");
});

test("link inválido mostra o erro de validação vindo do backend", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nova música" }).click();

  await page.getByLabel("Nome").fill("Wonderwall");
  await page.getByLabel("Artista").fill("Oasis");
  await page.getByLabel("Link", { exact: true }).fill("ftp://x");

  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByLabel("Link", { exact: true })).toHaveAttribute("aria-invalid", "true");
});

test("buscar, filtrar por status e ordenar", async ({ request, page }) => {
  for (const song of [
    { title: "Tempo Perdido", artist: "Legião Urbana", status: "learned" },
    { title: "Anna Júlia", artist: "Los Hermanos", status: "want_to_learn" },
    { title: "Wonderwall", artist: "Oasis", status: "learning" },
  ]) {
    const res = await request.post(`${TEST_SERVER}/api/songs`, {
      data: { ...song, notes: "", links: [{ url: "https://example.com/" + song.title }] },
    });
    expect(res.ok()).toBeTruthy();
  }

  await page.goto("/");
  await expect(page.locator("table tbody tr")).toHaveCount(3);

  await page.getByLabel("Buscar").fill("legiao");
  await expect(page.locator("table tbody tr")).toHaveCount(1);
  await expect(page.getByText("Tempo Perdido")).toBeVisible();

  await page.getByLabel("Buscar").fill("");
  await expect(page.locator("table tbody tr")).toHaveCount(3);

  await page.getByText("Aprendidas", { exact: true }).click();
  await expect(page.locator("table tbody tr")).toHaveCount(1);
  await expect(page.getByText("Tempo Perdido")).toBeVisible();

  await page.getByText("Todas", { exact: true }).click();
  await expect(page.locator("table tbody tr")).toHaveCount(3);

  await page.getByRole("combobox", { name: "Ordenar por" }).click();
  await page.getByRole("option", { name: "Artista" }).click();
  await expect(page.locator("table tbody tr")).toHaveText([
    /Tempo Perdido/,
    /Anna Júlia/,
    /Wonderwall/,
  ]);

  await page.getByRole("combobox", { name: "Ordenar por" }).click();
  await page.getByRole("option", { name: "Nome" }).click();
  await expect(page.locator("table tbody tr")).toHaveText([
    /Anna Júlia/,
    /Tempo Perdido/,
    /Wonderwall/,
  ]);
});

test("clicar no nome e nos botões de link abre a URL correta", async ({ request, page }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "learning",
      notes: "",
      links: [
        { url: "https://www.cifraclub.com.br/oasis/wonderwall/" },
        { url: "https://www.youtube.com/watch?v=6hzrDeceEKc" },
      ],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  const row = page.locator("table tbody tr").first();

  const [openNameReq] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/desktop/open-url") && r.method() === "POST"),
    row.getByText("Wonderwall").click(),
  ]);
  expect(openNameReq.postDataJSON()).toEqual({ url: "https://www.cifraclub.com.br/oasis/wonderwall/" });

  const [openLinkReq] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/desktop/open-url") && r.method() === "POST"),
    row.getByRole("button", { name: "YouTube" }).click(),
  ]);
  expect(openLinkReq.postDataJSON()).toEqual({ url: "https://www.youtube.com/watch?v=6hzrDeceEKc" });
});

test("editar adicionando um segundo link", async ({ request, page }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "learning",
      notes: "",
      links: [{ url: "https://www.cifraclub.com.br/oasis/wonderwall/" }],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("button", { name: "Editar" }).click();

  await page.getByRole("button", { name: "Adicionar outro link" }).click();
  await page.getByLabel("Link 2").fill("https://www.youtube.com/watch?v=6hzrDeceEKc");

  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Música salva")).toBeVisible();

  const row = page.locator("table tbody tr").first();
  await expect(row.getByRole("button", { name: "Cifra Club" })).toBeVisible();
  await expect(row.getByRole("button", { name: "YouTube" })).toBeVisible();
});

test("excluir música pede confirmação e some da lista", async ({ request, page }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "learning",
      notes: "",
      links: [{ url: "https://example.com/wonderwall" }],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("button", { name: "Excluir" }).click();

  const dialog = page.getByRole("dialog", { name: "Excluir música" });
  await expect(dialog.getByText("Excluir “Wonderwall — Oasis”?")).toBeVisible();
  await dialog.getByRole("button", { name: "Excluir" }).click();

  await expect(page.getByText("Nenhuma música ainda")).toBeVisible();
});

test("busca sem resultado mostra mensagem específica", async ({ request, page }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "learning",
      notes: "",
      links: [{ url: "https://example.com/wonderwall" }],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByLabel("Buscar").fill("zzzzz");

  await expect(page.getByText("Nenhuma música encontrada")).toBeVisible();
});
