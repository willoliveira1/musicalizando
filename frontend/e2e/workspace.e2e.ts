import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const YOUTUBE = "https://www.youtube.com/watch?v=6hzrDeceEKc";
const OTHER = "https://exemplo-de-cifras.com/oasis/wonderwall";

// Os sites nunca são acessados de verdade: o page.route também pega as
// requisições feitas de dentro dos iframes.
async function mockSites(page: Page) {
  const counts = { cifra: 0, youtube: 0, other: 0 };
  const html = (text: string) => ({ contentType: "text/html", body: `<html><body><h1>${text}</h1></body></html>` });
  await page.route("https://www.cifraclub.com.br/**", (route) => {
    counts.cifra++;
    return route.fulfill(html("cifra de teste"));
  });
  await page.route("https://www.youtube.com/embed/**", (route) => {
    counts.youtube++;
    return route.fulfill(html("vídeo de teste"));
  });
  await page.route("https://exemplo-de-cifras.com/**", (route) => {
    counts.other++;
    return route.fulfill(html("outro site de teste"));
  });
  return counts;
}

async function createSong(request: APIRequestContext, title: string, links: string[], artist = "Oasis") {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: { title, artist, status: "learning", notes: "", links: links.map((url) => ({ url })) },
  });
  expect(res.ok()).toBeTruthy();
}

async function setLimits(request: APIRequestContext, maxOpen: number | null, maxLoaded: number) {
  const res = await request.put(`${TEST_SERVER}/api/settings/tabs`, { data: { maxOpen, maxLoaded } });
  expect(res.ok()).toBeTruthy();
}

// Volta ao Repertório em tela cheia com abas abertas (pela gaveta).
async function openFullList(page: Page) {
  await page.getByRole("link", { name: "Repertório" }).click();
  await page.getByRole("button", { name: "Abrir lista completa" }).click();
  await expect(page.getByRole("region", { name: "Lista de músicas" })).toBeVisible();
}

// Clica num botão de link na linha da música, no Repertório em tela cheia.
async function openLinkOf(page: Page, song: string, site: string) {
  const row = page.locator("table tbody tr").filter({ hasText: song });
  await row.getByRole("button", { name: site }).click();
}

const frame = (page: Page, title: string) => page.locator(`iframe[title="${title}"]`);

test("abrir um link do Cifra Club cria uma aba com o site dentro do app", async ({ request, page }) => {
  await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA]);
  await page.goto("/");

  await expect(page.getByRole("tablist")).toHaveCount(0);
  await openLinkOf(page, "Wonderwall", "Cifra Club");

  await expect(page.getByRole("tab", { name: "Wonderwall — Cifra Club" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/#\/aba$/);
  await expect(page.frameLocator('iframe[title="Wonderwall — Cifra Club"]').getByText("cifra de teste")).toBeVisible();
});

test("abrir de novo o mesmo link não duplica a aba", async ({ request, page }) => {
  await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await openFullList(page);
  await openLinkOf(page, "Wonderwall", "Cifra Club");

  await expect(page.getByRole("tab")).toHaveCount(1);
});

test("link do YouTube abre o player com o tempo inicial", async ({ request, page }) => {
  await mockSites(page);
  await createSong(request, "Wonderwall", [`${YOUTUBE}&t=1m30s`]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "YouTube");

  await expect(frame(page, "Wonderwall — YouTube")).toHaveAttribute(
    "src",
    "https://www.youtube.com/embed/6hzrDeceEKc?start=90",
  );
});

// Ultimate Guitar proíbe ser embutido: desde a Etapa 14 ele abre em aba, numa
// janela colada (detalhes em site-windows.e2e.ts).
test("link do Ultimate Guitar cria aba sem iframe", async ({ request, page }) => {
  const ug = "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144";
  await createSong(request, "Wonderwall", [ug]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Ultimate Guitar");

  await expect(page.getByRole("tab", { name: "Wonderwall — Ultimate Guitar" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("site de outro domínio que bloqueia abre sem iframe (janela colada)", async ({ request, page }) => {
  await mockSites(page);
  await page.route("**/api/link-info/embeddable**", (route) =>
    route.fulfill({ json: { embeddable: false, checked: true, reason: "x-frame-options" } }),
  );
  await createSong(request, "Wonderwall", [OTHER]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Link");

  await expect(page.getByRole("tab", { name: "Wonderwall — Link" })).toHaveAttribute("aria-selected", "true");
  await expect(frame(page, "Wonderwall — Link")).toHaveCount(0);

  await page.getByRole("button", { name: "Fechar aba Wonderwall — Link" }).click();
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();
});

test("site de outro domínio liberado abre na aba", async ({ request, page }) => {
  await mockSites(page);
  await page.route("**/api/link-info/embeddable**", (route) =>
    route.fulfill({ json: { embeddable: true, checked: true, reason: "" } }),
  );
  await createSong(request, "Wonderwall", [OTHER]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Link");
  await expect(page.frameLocator('iframe[title="Wonderwall — Link"]').getByText("outro site de teste")).toBeVisible();
});

test("se a conferência do site falhar, a aba tenta carregar mesmo assim", async ({ request, page }) => {
  await mockSites(page);
  await page.route("**/api/link-info/embeddable**", (route) => route.abort());
  await createSong(request, "Wonderwall", [OTHER]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Link");
  await expect(page.frameLocator('iframe[title="Wonderwall — Link"]').getByText("outro site de teste")).toBeVisible();
});

test("trocar de aba mantém o outro site carregado, escondido", async ({ request, page }) => {
  await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA, YOUTUBE]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await openFullList(page);
  await openLinkOf(page, "Wonderwall", "YouTube");

  await page.getByRole("tab", { name: "Wonderwall — Cifra Club" }).click();
  await expect(page.getByRole("tab", { name: "Wonderwall — Cifra Club" })).toHaveAttribute("aria-selected", "true");
  await expect(frame(page, "Wonderwall — Cifra Club")).toBeVisible();
  await expect(frame(page, "Wonderwall — YouTube")).toBeAttached();
  await expect(frame(page, "Wonderwall — YouTube")).toBeHidden();
});

test("com 1 aba carregada, trocar de aba troca qual site existe", async ({ request, page }) => {
  await mockSites(page);
  await setLimits(request, 10, 1);
  await createSong(request, "Wonderwall", [CIFRA, YOUTUBE]);
  await page.goto("/");

  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await openFullList(page);
  await openLinkOf(page, "Wonderwall", "YouTube");
  await expect(page.locator("iframe")).toHaveCount(1);
  await expect(frame(page, "Wonderwall — YouTube")).toBeAttached();

  await page.getByRole("tab", { name: "Wonderwall — Cifra Club" }).click();
  await expect(page.locator("iframe")).toHaveCount(1);
  await expect(frame(page, "Wonderwall — Cifra Club")).toBeAttached();
});

test("passar do limite de abas abertas fecha a vista há mais tempo", async ({ request, page }) => {
  await mockSites(page);
  await setLimits(request, 2, 2);
  for (const name of ["Um", "Dois", "Tres"]) {
    await createSong(request, name, [`https://www.cifraclub.com.br/oasis/${name.toLowerCase()}/`]);
  }
  await page.goto("/");

  for (const name of ["Um", "Dois", "Tres"]) {
    if (name !== "Um") await openFullList(page);
    await openLinkOf(page, name, "Cifra Club");
  }

  await expect(page.getByRole("tab")).toHaveText(["Dois — Cifra Club", "Tres — Cifra Club"]);
});

test("fechar a aba ativa seleciona a da direita; fechar a última volta ao Repertório", async ({ request, page }) => {
  await mockSites(page);
  for (const name of ["Um", "Dois", "Tres"]) {
    await createSong(request, name, [`https://www.cifraclub.com.br/oasis/${name.toLowerCase()}/`]);
  }
  await page.goto("/");
  for (const name of ["Um", "Dois", "Tres"]) {
    if (name !== "Um") await openFullList(page);
    await openLinkOf(page, name, "Cifra Club");
  }

  await page.getByRole("tab", { name: "Dois — Cifra Club" }).click();
  await page.getByRole("button", { name: "Fechar aba Dois — Cifra Club" }).click();
  await expect(page.getByRole("tab", { name: "Tres — Cifra Club" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Fechar aba Tres — Cifra Club" }).click();
  await expect(page.getByRole("tab", { name: "Um — Cifra Club" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Fechar aba Um — Cifra Club" }).click();
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();
  await expect(page).toHaveURL(/\/(#\/)?$/);
});

test("em outra página a barra continua, sem aba selecionada", async ({ request, page }) => {
  await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Cifra Club");

  await page.getByRole("link", { name: "Acordes" }).click();
  await expect(page.getByRole("heading", { name: "Acordes" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Wonderwall — Cifra Club" })).toHaveAttribute("aria-selected", "false");
  await expect(page.getByRole("button", { name: "Recarregar aba" })).toBeDisabled();

  await page.getByRole("tab", { name: "Wonderwall — Cifra Club" }).click();
  await expect(page).toHaveURL(/#\/aba$/);
  await expect(frame(page, "Wonderwall — Cifra Club")).toBeVisible();
});

test("as abas voltam ao recarregar, e só a ativa carrega", async ({ request, page }) => {
  await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA, YOUTUBE]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await openFullList(page);

  await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().includes("/api/ui-state") &&
        r.request().method() === "PUT" &&
        r.request().postDataJSON().tabs.length === 2,
    ),
    openLinkOf(page, "Wonderwall", "YouTube"),
  ]);

  await page.reload();
  await expect(page).toHaveURL(/#\/aba$/);
  await expect(page.getByRole("tab")).toHaveCount(2);
  await expect(page.getByRole("tab", { name: "Wonderwall — YouTube" })).toHaveAttribute("aria-selected", "true");
  await expect(frame(page, "Wonderwall — YouTube")).toBeAttached();
  await expect(frame(page, "Wonderwall — Cifra Club")).toHaveCount(0);
});

test("recarregar a aba pede o site de novo", async ({ request, page }) => {
  const counts = await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await expect(page.frameLocator('iframe[title="Wonderwall — Cifra Club"]').getByText("cifra de teste")).toBeVisible();
  const before = counts.cifra;

  await page.getByRole("button", { name: "Recarregar aba" }).click();

  await expect.poll(() => counts.cifra).toBeGreaterThan(before);
  await expect(frame(page, "Wonderwall — Cifra Club")).toHaveAttribute("src", CIFRA);
});

test("10 abas cabem na barra", async ({ request, page }) => {
  await mockSites(page);
  const names = Array.from({ length: 10 }, (_, i) => `Musica ${String(i + 1).padStart(2, "0")}`);
  for (const name of names) {
    await createSong(request, name, [`https://www.cifraclub.com.br/oasis/m${name.slice(-2)}/`]);
  }
  await page.goto("/");
  for (const [i, name] of names.entries()) {
    if (i > 0) await openFullList(page);
    await openLinkOf(page, name, "Cifra Club");
  }

  await expect(page.getByRole("tab")).toHaveCount(10);
  const tablist = page.getByRole("tablist", { name: "Abas abertas" });
  const size = await tablist.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
  expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
});

// Parte 4 — gaveta do Repertório e teclas

const drawer = (page: Page) => page.getByRole("complementary", { name: "Repertório" });

async function openCifraTab(page: Page, request: APIRequestContext) {
  await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA, YOUTUBE]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await expect(frame(page, "Wonderwall — Cifra Club")).toBeVisible();
}

test("com abas abertas, Repertório abre e fecha a gaveta por cima do site", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Repertório" }).click();
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page).getByLabel("Buscar na lista")).toBeFocused();
  await expect(frame(page, "Wonderwall — Cifra Club")).toBeAttached();

  await page.getByRole("link", { name: "Repertório" }).click();
  await expect(drawer(page)).toBeHidden();
});

test("clicar num link da gaveta abre a aba e esconde a gaveta; o × também fecha", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Repertório" }).click();
  await drawer(page).getByRole("button", { name: "YouTube" }).click();
  await expect(drawer(page)).toBeHidden();
  await expect(page.getByRole("tab", { name: "Wonderwall — YouTube" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("link", { name: "Repertório" }).click();
  await drawer(page).getByRole("button", { name: "Fechar lista" }).click();
  await expect(drawer(page)).toBeHidden();
});

test("a busca da gaveta filtra as músicas", async ({ request, page }) => {
  await openCifraTab(page, request);
  await createSong(request, "Tempo Perdido", ["https://www.cifraclub.com.br/legiao-urbana/tempo-perdido/"], "Legião Urbana");
  await createSong(request, "Anna Júlia", ["https://www.cifraclub.com.br/los-hermanos/anna-julia/"], "Los Hermanos");

  await page.getByRole("link", { name: "Repertório" }).click();
  const list = page.getByRole("region", { name: "Músicas da gaveta" });
  await expect(list.getByText("Anna Júlia")).toBeVisible();

  await drawer(page).getByLabel("Buscar na lista").fill("legiao");
  await expect(list.getByText("Tempo Perdido")).toBeVisible();
  await expect(list.getByText("Anna Júlia")).toBeHidden();
  await expect(list.getByText("Wonderwall")).toBeHidden();
});

test("Abrir lista completa mostra o Repertório em tela cheia com as abas abertas", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Repertório" }).click();
  await page.getByRole("button", { name: "Abrir lista completa" }).click();

  await expect(page).toHaveURL(/\/(#\/)?$/);
  await expect(page.getByRole("region", { name: "Lista de músicas" }).getByRole("table")).toBeVisible();
  await expect(drawer(page)).toBeHidden();
  await expect(page.getByRole("tab", { name: "Wonderwall — Cifra Club" })).toHaveAttribute("aria-selected", "false");
});

test("Repertório estando em outra página volta para o site com a gaveta aberta", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Acordes" }).click();
  await expect(page.getByRole("heading", { name: "Acordes" })).toBeVisible();

  await page.getByRole("link", { name: "Repertório" }).click();
  await expect(page).toHaveURL(/#\/aba$/);
  await expect(drawer(page)).toBeVisible();
});

test("Esc com a janela de cadastro aberta sobre a gaveta fecha só a janela", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Repertório" }).click();
  await drawer(page).getByRole("button", { name: "Nova música" }).click();
  await expect(page.getByRole("dialog", { name: "Nova música" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Nova música" })).toBeHidden();
  await expect(drawer(page)).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(1);
});

test("Esc na página fecha primeiro a gaveta e depois a aba", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Repertório" }).click();
  await expect(drawer(page)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(page.getByRole("tab")).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("tablist")).toHaveCount(0);
});

test("F5 na página recarrega o site da aba", async ({ request, page }) => {
  const counts = await mockSites(page);
  await createSong(request, "Wonderwall", [CIFRA]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await expect(page.frameLocator('iframe[title="Wonderwall — Cifra Club"]').getByText("cifra de teste")).toBeVisible();
  const before = counts.cifra;

  await page.getByRole("tab", { name: "Wonderwall — Cifra Club" }).focus();
  await page.keyboard.press("F5");

  await expect.poll(() => counts.cifra).toBeGreaterThan(before);
  await expect(page).toHaveURL(/#\/aba$/);
});

// Mesmo evento que o Go dispara (desktop.ShortcutJS).
const nativeEscape = (page: Page, windowFullscreen = false) =>
  page.evaluate(
    (windowFullscreen) =>
      window.dispatchEvent(new CustomEvent("app-shortcut", { detail: { key: "escape", windowFullscreen } })),
    windowFullscreen,
  );

test("o Esc nativo fecha a aba só quando o foco está dentro do site", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("tab", { name: "Wonderwall — Cifra Club" }).focus();
  await nativeEscape(page);
  await expect(page.getByRole("tab")).toHaveCount(1);

  await page.frameLocator('iframe[title="Wonderwall — Cifra Club"]').getByText("cifra de teste").click();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
  await nativeEscape(page);
  await expect(page.getByRole("tablist")).toHaveCount(0);
});

test("o Esc nativo que o Go viu em tela cheia não fecha a aba", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.frameLocator('iframe[title="Wonderwall — Cifra Club"]').getByText("cifra de teste").click();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
  await nativeEscape(page, true);

  // O mesmo Esc sem tela cheia fecha: prova que o evento foi tratado.
  await expect(page.getByRole("tab")).toHaveCount(1);
  await nativeEscape(page);
  await expect(page.getByRole("tablist")).toHaveCount(0);
});

test("Esc em outra página não fecha abas", async ({ request, page }) => {
  await openCifraTab(page, request);

  await page.getByRole("link", { name: "Acordes" }).click();
  await expect(page.getByRole("heading", { name: "Acordes" })).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(page.getByRole("tab")).toHaveCount(1);
});

// Clique duplo em "Repertório" (Etapa 25): atalho para a lista completa.
test("com abas abertas, clique duplo em Repertório abre a lista completa", async ({ page, request }) => {
  await createSong(request, "Wonderwall", ["https://www.cifraclub.com.br/oasis/wonderwall/"]);
  await page.goto("/");
  await page.locator("table tbody tr").getByRole("button", { name: "Cifra Club" }).click();
  await expect(page).toHaveURL(/#\/aba$/);

  const repertorio = page.getByRole("navigation").getByRole("link", { name: "Repertório" });

  // Clique simples continua abrindo a gaveta.
  await repertorio.click();
  await expect(page.getByRole("complementary", { name: "Repertório" })).toBeVisible();
  await expect(page).toHaveURL(/#\/aba$/);

  // Clique duplo leva para a lista completa, com a aba intacta.
  await repertorio.dblclick();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Repertório" })).toBeHidden();
  await expect(page.getByRole("tab")).toHaveCount(1);
});

test("na barra recolhida, o clique duplo faz o mesmo", async ({ page, request }) => {
  await createSong(request, "Wonderwall", ["https://www.cifraclub.com.br/oasis/wonderwall/"]);
  await page.goto("/");
  await page.locator("table tbody tr").getByRole("button", { name: "Cifra Club" }).click();
  await page.getByRole("button", { name: "Minimizar menu" }).click();

  await page.getByRole("navigation").getByRole("link", { name: "Repertório" }).dblclick();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole("tab")).toHaveCount(1);
});

test("sem abas abertas, o clique duplo não atrapalha", async ({ page }) => {
  await page.goto("/#/acordes");
  await page.getByRole("navigation").getByRole("link", { name: "Repertório" }).dblclick();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();
});
