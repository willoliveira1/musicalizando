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

  // A ordenação é pelos cabeçalhos da tabela (Etapa 16).
  await expect(page.locator("table tbody tr")).toHaveText([
    /Tempo Perdido/,
    /Anna Júlia/,
    /Wonderwall/,
  ]);

  await page.getByRole("columnheader", { name: "Música" }).getByRole("button").click();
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

// --- Estilo musical e ordenação pelos cabeçalhos (Etapa 16) ---

async function criarMusica(
  request: import("@playwright/test").APIRequestContext,
  data: { title: string; artist: string; status?: string; genre?: string },
) {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      status: "learning",
      genre: "",
      notes: "",
      links: [{ url: `https://www.cifraclub.com.br/${encodeURIComponent(data.title)}/` }],
      ...data,
    },
  });
  expect(res.ok()).toBeTruthy();
}

test("o estilo musical é escolhido pelo menu da lista", async ({ page, request }) => {
  await criarMusica(request, { title: "Wonderwall", artist: "Oasis", genre: "Rock" });
  await criarMusica(request, { title: "Drive", artist: "Incubus" });

  await page.goto("/");
  // Cada troca fecha o menu; esperar por isso antes do próximo clique, senão
  // o clique seguinte só fecharia o menu que ficou aberto.
  const menuFechado = () => expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Estilo de Wonderwall: Rock" })).toBeVisible();

  // Música sem estilo mostra um traço.
  const semEstilo = page.getByRole("button", { name: "Estilo de Drive: sem estilo" });
  await expect(semEstilo).toBeVisible();

  // Escolher um estilo que já existe.
  await semEstilo.click();
  await page.getByRole("menuitem", { name: "Rock", exact: true }).click();
  await expect(page.getByRole("button", { name: "Estilo de Drive: Rock" })).toBeVisible();
  await menuFechado();

  // Criar um estilo novo.
  await page.getByRole("button", { name: "Estilo de Drive: Rock" }).click();
  await page.getByRole("menuitem", { name: "Novo estilo…" }).click();
  await page.getByLabel("Nome do estilo").fill("Funk Rock");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("button", { name: "Estilo de Drive: Funk Rock" })).toBeVisible();
  await menuFechado();

  // O estilo novo passa a ser oferecido para as outras músicas.
  await page.getByRole("button", { name: "Estilo de Wonderwall: Rock" }).click();
  await page.getByRole("menuitem", { name: "Funk Rock" }).click();
  await expect(page.getByRole("button", { name: "Estilo de Wonderwall: Funk Rock" })).toBeVisible();
  await menuFechado();

  // Limpar volta para sem estilo, e a troca sobrevive ao recarregar.
  await page.getByRole("button", { name: "Estilo de Drive: Funk Rock" }).click();
  await page.getByRole("menuitem", { name: "Limpar" }).click();
  await expect(page.getByRole("button", { name: "Estilo de Drive: sem estilo" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Estilo de Drive: sem estilo" })).toBeVisible();
});

test("o estilo também é editável no formulário, sugerindo os já usados", async ({ page, request }) => {
  await criarMusica(request, { title: "Wonderwall", artist: "Oasis", genre: "Rock" });

  await page.goto("/");
  await page.getByRole("button", { name: "Editar" }).click();
  // O rótulo também pertence à lista de sugestões: pegar o campo pelo papel.
  const campo = page.getByRole("combobox", { name: "Estilo musical" });
  await expect(campo).toHaveValue("Rock");

  // O campo sugere o que já existe...
  await campo.fill("");
  await campo.click();
  await expect(page.getByRole("option", { name: "Rock" })).toBeVisible();

  // ...e aceita um estilo novo.
  await campo.fill("Britpop");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("button", { name: "Estilo de Wonderwall: Britpop" })).toBeVisible();
});

test("os cabeçalhos ordenam crescente e decrescente", async ({ page, request }) => {
  await criarMusica(request, { title: "Creep", artist: "Radiohead", status: "learned", genre: "Rock" });
  await criarMusica(request, { title: "Bolero", artist: "Zeca", status: "none" });
  await criarMusica(request, { title: "Asa Branca", artist: "Luiz Gonzaga", status: "want_to_learn", genre: "Baião" });

  await page.goto("/");
  const linhas = page.locator("table tbody tr");
  const cabecalho = (nome: string) => page.getByRole("columnheader", { name: nome });
  const ordenarPor = (nome: string) => cabecalho(nome).getByRole("button");

  // O padrão é por artista, crescente.
  await expect(linhas).toHaveText([/Asa Branca/, /Creep/, /Bolero/]);
  await expect(cabecalho("Artista")).toHaveAttribute("aria-sort", "ascending");
  await expect(cabecalho("Música")).toHaveAttribute("aria-sort", "none");

  await ordenarPor("Música").click();
  await expect(linhas).toHaveText([/Asa Branca/, /Bolero/, /Creep/]);
  await expect(cabecalho("Música")).toHaveAttribute("aria-sort", "ascending");

  // Clicar de novo na mesma coluna inverte.
  await ordenarPor("Música").click();
  await expect(linhas).toHaveText([/Creep/, /Bolero/, /Asa Branca/]);
  await expect(cabecalho("Música")).toHaveAttribute("aria-sort", "descending");

  // Status vai na ordem do aprendizado, não na alfabética.
  await ordenarPor("Status").click();
  await expect(linhas).toHaveText([/Bolero/, /Asa Branca/, /Creep/]);
  await expect(cabecalho("Status")).toHaveAttribute("aria-sort", "ascending");
  await ordenarPor("Status").click();
  await expect(linhas).toHaveText([/Creep/, /Asa Branca/, /Bolero/]);

  // Estilo: quem não tem fica no fim nos dois sentidos.
  await ordenarPor("Estilo").click();
  await expect(linhas).toHaveText([/Asa Branca/, /Creep/, /Bolero/]);
  await ordenarPor("Estilo").click();
  await expect(linhas).toHaveText([/Creep/, /Asa Branca/, /Bolero/]);
  await expect(cabecalho("Estilo")).toHaveAttribute("aria-sort", "descending");
});

// --- Clicar em qualquer lugar da linha (Etapa 19) ---

test("na lista completa, clicar na linha abre a música; nos controles, não", async ({ page, request }) => {
  await criarMusica(request, { title: "Wonderwall", artist: "Oasis", genre: "Rock" });

  await page.goto("/");
  const linha = page.locator("table tbody tr").filter({ hasText: "Wonderwall" });

  // Clicar no artista (fora de qualquer botão) abre a aba.
  await linha.getByText("Oasis").click();
  await expect(page.getByRole("tab", { name: /Wonderwall/ })).toBeVisible();

  // Voltar para a lista e conferir que os controles continuam sendo controles.
  await page.getByRole("link", { name: "Repertório" }).click();
  await page.getByRole("button", { name: "Abrir lista completa" }).click();

  await page.getByRole("button", { name: "Status de Wonderwall: Aprendendo" }).click();
  await expect(page.getByRole("menuitem", { name: "Aprendida" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tab")).toHaveCount(1); // nenhuma aba nova

  await page.getByRole("button", { name: "Editar" }).click();
  await expect(page.getByRole("heading", { name: "Editar música" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("tab")).toHaveCount(1);
});

test("na gaveta, clicar no cartão da música abre a aba", async ({ page, request }) => {
  await criarMusica(request, { title: "Wonderwall", artist: "Oasis" });
  await criarMusica(request, { title: "Creep", artist: "Radiohead" });

  await page.goto("/");
  // Abre uma aba primeiro, para a gaveta existir por cima do site.
  await page.locator("table tbody tr").filter({ hasText: "Creep" }).getByRole("button", { name: "Cifra Club" }).click();
  await page.getByRole("link", { name: "Repertório" }).click();

  const gaveta = page.getByRole("complementary", { name: "Repertório" });
  const cartao = gaveta.locator(".song-card").filter({ hasText: "Wonderwall" });

  // No nome do artista: fora de qualquer botão.
  await cartao.getByText("Oasis").click();
  await expect(page.getByRole("tab", { name: /Wonderwall/ })).toBeVisible();
});

test("na gaveta, a bolinha de status também abre a música", async ({ page, request }) => {
  await criarMusica(request, { title: "Wonderwall", artist: "Oasis", status: "learning" });
  await criarMusica(request, { title: "Creep", artist: "Radiohead" });

  await page.goto("/");
  await page.locator("table tbody tr").filter({ hasText: "Creep" }).getByRole("button", { name: "Cifra Club" }).click();
  await page.getByRole("link", { name: "Repertório" }).click();

  const gaveta = page.getByRole("complementary", { name: "Repertório" });
  const cartao = gaveta.locator(".song-card").filter({ hasText: "Wonderwall" });

  // A bolinha é enfeite (role="img"), não controle.
  await cartao.getByRole("img", { name: "Aprendendo" }).click();
  await expect(page.getByRole("tab", { name: /Wonderwall/ })).toBeVisible();
});

// Nome longo não pode quebrar em duas linhas (Etapa 23): foi o que aconteceu
// com "Admirável Mundo Novo" quando os links ocupavam a largura com o nome do
// site escrito.
test("o nome da música cabe em uma linha só", async ({ page, request }) => {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Admirável Mundo Novo",
      artist: "Pitty",
      status: "none",
      genre: "",
      notes: "",
      links: [
        { url: "https://www.cifraclub.com.br/pitty/admiravel-chip-novo/" },
        { url: "https://tabs.ultimate-guitar.com/tab/pitty/admiravel-chip-novo-chords-1" },
      ],
    },
  });
  expect(res.ok()).toBeTruthy();

  await page.goto("/");
  const nome = page.getByRole("button", { name: "Admirável Mundo Novo", exact: true });
  await expect(nome).toBeVisible();

  const linhas = await nome.evaluate((el) => {
    const altura = el.getBoundingClientRect().height;
    const alturaDaLinha = parseFloat(getComputedStyle(el).lineHeight);
    return Math.round(altura / alturaDaLinha);
  });
  expect(linhas).toBe(1);

  // Os links continuam clicáveis, agora como ícones.
  await expect(page.getByRole("button", { name: "Cifra Club" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ultimate Guitar" })).toBeVisible();
});

test("música com a mesma grafia sem acento vira link na que já existe", async ({ page, request }) => {
  await request.post(`${TEST_SERVER}/api/songs`, {
    data: {
      title: "Admirável Chip Novo",
      artist: "Pitty",
      status: "learning",
      links: [{ url: "https://www.cifraclub.com.br/pitty/admiravel-chip-novo/" }],
    },
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Nova música" }).click();

  await page.getByLabel("Link", { exact: true }).fill("https://www.youtube.com/watch?v=abc123");
  await page.getByLabel("Nome").fill("Admiravel Chip Novo");
  await page.getByLabel("Artista").fill("pitty");
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText('Link adicionado a "Admirável Chip Novo"')).toBeVisible();

  // Uma linha só, com os dois links e a grafia acentuada.
  const row = page.locator("table tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row.getByText("Admirável Chip Novo")).toBeVisible();
  await expect(row.getByRole("button", { name: "Cifra Club" })).toBeVisible();
  await expect(row.getByRole("button", { name: "YouTube" })).toBeVisible();
});

test("renomear uma música para outra que já existe é recusado", async ({ page, request }) => {
  for (const [title, slug] of [
    ["Admirável Chip Novo", "admiravel-chip-novo"],
    ["Equalize", "equalize"],
  ]) {
    await request.post(`${TEST_SERVER}/api/songs`, {
      data: {
        title,
        artist: "Pitty",
        status: "learning",
        links: [{ url: `https://www.cifraclub.com.br/pitty/${slug}/` }],
      },
    });
  }

  await page.goto("/");
  await page.getByRole("row", { name: /Equalize/ }).getByRole("button", { name: "Editar" }).click();
  await page.getByLabel("Nome").fill("Admiravel Chip Novo");
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText('Já existe "Admiravel Chip Novo" de Pitty no repertório')).toBeVisible();
  await expect(page.locator("table tbody tr")).toHaveCount(2);
});

// O botão do cabeçalho da gaveta troca a ordem da lista sem abrir a lista
// completa: por artista (padrão) ou pelo nome da música.
test("na gaveta, o botão do cabeçalho alterna a ordem entre música e artista", async ({ page, request }) => {
  await criarMusica(request, { title: "Zumbi", artist: "Alice" });
  await criarMusica(request, { title: "Amanhã", artist: "Zeca" });

  await page.goto("/");
  // Abre uma aba primeiro, para a gaveta existir por cima do site.
  await page.locator("table tbody tr").filter({ hasText: "Zumbi" }).getByRole("button", { name: "Cifra Club" }).click();
  await page.getByRole("link", { name: "Repertório" }).click();

  const gaveta = page.getByRole("complementary", { name: "Repertório" });
  const cartoes = gaveta.locator(".song-card");

  // Padrão: por artista (Alice antes de Zeca).
  await expect(cartoes).toHaveText([/Zumbi/, /Amanhã/]);

  await gaveta.getByRole("button", { name: "Ordenar por música" }).click();
  await expect(cartoes).toHaveText([/Amanhã/, /Zumbi/]);

  await gaveta.getByRole("button", { name: "Ordenar por artista" }).click();
  await expect(cartoes).toHaveText([/Zumbi/, /Amanhã/]);
});
