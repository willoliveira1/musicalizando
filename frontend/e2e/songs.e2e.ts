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

test("Ultimate Guitar e Songsterr abrem em abas, sem iframe", async ({ request, page }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "learning",
      notes: "",
      links: [
        { url: "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144" },
        { url: "https://www.songsterr.com/a/wsa/oasis-wonderwall-tab-s1" },
      ],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  const row = page.locator("table tbody tr").first();

  // Os dois proíbem ser embutidos: abrem em aba, numa janela colada (Etapa 14).
  await row.getByText("Wonderwall").click();
  await expect(page.getByRole("tab", { name: "Wonderwall — Ultimate Guitar" })).toBeVisible();

  await page.getByRole("link", { name: "Repertório" }).click();
  await page.getByRole("complementary", { name: "Repertório" }).getByRole("button", { name: "Songsterr" }).click();
  await expect(page.getByRole("tab", { name: "Wonderwall — Songsterr" })).toHaveAttribute("aria-selected", "true");

  await expect(page.locator("iframe")).toHaveCount(0);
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

async function createSongs(request: import("@playwright/test").APIRequestContext, count: number) {
  for (let i = 1; i <= count; i++) {
    const res = await request.post(`${TEST_SERVER}/api/songs`, {
      data: {
        title: `Música ${String(i).padStart(2, "0")}`,
        artist: "Artista",
        status: "learning",
        notes: "",
        links: [{ url: `https://example.com/${i}` }],
      },
    });
    expect(res.ok()).toBeTruthy();
  }
}

test("com muitas músicas só a lista rola; título, filtros e cabeçalho ficam na tela", async ({ request, page }) => {
  await createSongs(request, 40);
  await page.goto("/");

  const region = page.getByRole("region", { name: "Lista de músicas" });
  await expect(region.getByRole("row")).toHaveCount(41);

  const doc = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
  expect(doc.scrollHeight).toBeLessThanOrEqual(doc.clientHeight);

  const list = await region.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);

  await region.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });

  await expect(page.getByRole("heading", { name: "Repertório" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Nova música" })).toBeInViewport();
  await expect(page.getByRole("columnheader", { name: "Música" })).toBeInViewport();
  await expect(page.getByText("Música 40")).toBeInViewport();
});

test("com poucas músicas a lista não rola", async ({ request, page }) => {
  await createSongs(request, 3);
  await page.goto("/");

  const region = page.getByRole("region", { name: "Lista de músicas" });
  await expect(region.getByRole("row")).toHaveCount(4);

  const list = await region.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  expect(list.scrollHeight).toBeLessThanOrEqual(list.clientHeight);
});

test("trocar o status pela lista, sem abrir a edição", async ({ page, request }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Wonderwall",
      artist: "Oasis",
      status: "want_to_learn",
      notes: "com capotraste",
      links: [{ url: "https://www.cifraclub.com.br/oasis/wonderwall/" }],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  const selo = page.getByRole("button", { name: "Status de Wonderwall: Quero aprender" });
  await expect(selo).toBeVisible();

  await selo.click();
  await page.getByRole("menuitem", { name: "Aprendida" }).click();

  await expect(page.getByRole("button", { name: "Status de Wonderwall: Aprendida" })).toBeVisible();

  // O resto da música continua igual, e a troca sobrevive ao recarregar.
  await page.reload();
  await expect(page.getByRole("button", { name: "Status de Wonderwall: Aprendida" })).toBeVisible();
  const salva = await (await request.get(`${TEST_SERVER}/api/songs`)).json();
  expect(salva.items[0]).toMatchObject({ status: "learned", notes: "com capotraste" });
  expect(salva.items[0].links).toHaveLength(1);

  // O filtro por status acompanha.
  await page.getByText("Aprendidas", { exact: true }).click();
  await expect(page.locator("table tbody tr")).toHaveCount(1);
});

test("música sem status aparece no filtro e pode ser classificada", async ({ page, request }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Drive",
      artist: "Incubus",
      status: "none",
      notes: "",
      links: [{ url: "https://www.cifraclub.com.br/incubus/drive/" }],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Status de Drive: Sem status" })).toBeVisible();

  // O filtro do topo (o outro "Sem status" é o selo da música).
  await page.getByLabel("Filtrar por status").getByText("Sem status", { exact: true }).click();
  await expect(page.locator("table tbody tr")).toHaveCount(1);

  await page.getByRole("button", { name: "Status de Drive: Sem status" }).click();
  await page.getByRole("menuitem", { name: "Aprendendo" }).click();

  // Saiu do filtro "Sem status" porque agora tem um.
  await expect(page.getByText("Nenhuma música encontrada")).toBeVisible();
});
