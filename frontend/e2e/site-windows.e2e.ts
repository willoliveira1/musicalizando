import type { APIRequestContext, Page, Request } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";

const UG = "https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144";
const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";
const OTHER = "https://exemplo-de-cifras.com/oasis/wonderwall";

type SyncState = { loaded: { id: string; url: string }[]; visible: string; area: { width: number; scale: number } };

const isSync = (r: Request) => r.url().includes("/api/site-windows") && r.method() === "PUT";
const syncBody = (r: Request) => r.postDataJSON() as SyncState;

// Guarda todos os estados pedidos pela tela.
function recordSyncs(page: Page) {
  const states: SyncState[] = [];
  page.on("request", (r) => {
    if (isSync(r)) states.push(syncBody(r));
  });
  return states;
}

const lastSync = async (page: Page, match: (s: SyncState) => boolean) => {
  const request = await page.waitForRequest((r) => isSync(r) && match(syncBody(r)));
  return syncBody(request);
};

async function createSong(request: APIRequestContext, title: string, links: string[]) {
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: { title, artist: "Oasis", status: "learning", notes: "", links: links.map((url) => ({ url })) },
  });
  expect(res.ok()).toBeTruthy();
}

async function openLinkOf(page: Page, song: string, site: string) {
  await page.locator("table tbody tr").filter({ hasText: song }).getByRole("button", { name: site }).click();
}

test("abrir Ultimate Guitar pede a janela colada, visível na área da aba", async ({ page, request }) => {
  await createSong(request, "Wonderwall", [UG]);
  await page.goto("/");

  const sync = lastSync(page, (s) => s.visible !== "");
  await openLinkOf(page, "Wonderwall", "Ultimate Guitar");

  const state = await sync;
  expect(state.loaded.map((w) => w.id)).toEqual([UG]);
  expect(state.visible).toBe(UG);
  expect(state.area.width).toBeGreaterThan(100);
  expect(state.area.scale).toBeGreaterThan(0);

  // Nada de iframe nem do aviso antigo da tela 7.
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByText("Este site não permite ser aberto dentro do app")).toHaveCount(0);
});

test("a gaveta e outra página escondem a janela, sem descarregar", async ({ page, request }) => {
  await createSong(request, "Wonderwall", [UG]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Ultimate Guitar");
  await lastSync(page, (s) => s.visible === UG);

  const escondeu = lastSync(page, (s) => s.visible === "");
  await page.getByRole("link", { name: "Repertório" }).click();
  expect((await escondeu).loaded.map((w) => w.id)).toEqual([UG]); // continua carregada

  const voltou = lastSync(page, (s) => s.visible === UG);
  await page.getByRole("complementary", { name: "Repertório" }).getByRole("button", { name: "Fechar lista" }).click();
  await voltou;

  const emAcordes = lastSync(page, (s) => s.visible === "");
  await page.getByRole("link", { name: "Acordes" }).click();
  expect((await emAcordes).loaded).toHaveLength(1);
});

test("fechar a aba tira a janela da lista", async ({ page, request }) => {
  await createSong(request, "Wonderwall", [UG]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Ultimate Guitar");
  await lastSync(page, (s) => s.visible === UG);

  const fechou = lastSync(page, (s) => s.loaded.length === 0);
  await page.getByRole("button", { name: /^Fechar aba/ }).click();
  expect((await fechou).visible).toBe("");
});

test("site desconhecido que bloqueia vira janela; site liberado continua embutido", async ({ page, request }) => {
  await page.route("**/api/link-info/embeddable**", (route) =>
    route.fulfill({ json: { embeddable: false, checked: true, reason: "x-frame-options" } }),
  );
  await createSong(request, "Wonderwall", [OTHER]);
  await page.goto("/");

  const sync = lastSync(page, (s) => s.visible === OTHER);
  await openLinkOf(page, "Wonderwall", "Link");
  await sync;
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("site embutido não gera janela nenhuma", async ({ page, request }) => {
  await page.route("https://www.cifraclub.com.br/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>cifra de teste</h1>" }),
  );
  await createSong(request, "Wonderwall", [CIFRA]);
  await page.goto("/");
  const states = recordSyncs(page);

  await openLinkOf(page, "Wonderwall", "Cifra Club");
  await expect(page.frameLocator('iframe[title="Wonderwall — Cifra Club"]').getByText("cifra de teste")).toBeVisible();

  expect(states.every((s) => s.loaded.length === 0 && s.visible === "")).toBe(true);
});

test("Abrir no navegador manda a aba ativa para o navegador padrão", async ({ page, request }) => {
  await createSong(request, "Wonderwall", [UG]);
  await page.goto("/");
  await openLinkOf(page, "Wonderwall", "Ultimate Guitar");
  await lastSync(page, (s) => s.visible === UG);

  const [openRequest] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/api/desktop/open-url") && r.method() === "POST"),
    page.getByRole("button", { name: "Abrir no navegador" }).click(),
  ]);
  expect(openRequest.postDataJSON()).toEqual({ url: UG });
});

// Chordify faz verificação "não sou um robô", que só passa numa página de
// verdade — nunca dentro de um iframe. Ele vai para a janela colada por estar
// na lista do app, sem depender da ida ao site para conferir cabeçalhos
// (Etapa 27).
test("Chordify abre na janela colada sem precisar conferir o site", async ({ page, request }) => {
  const CHORDIFY = "https://chordify.net/chords/play-the-fool-future-mondays-topic";
  await createSong(request, "Play The Fool", [CHORDIFY]);

  let conferiu = false;
  await page.route("**/api/link-info/embeddable**", (route) => {
    conferiu = true;
    return route.fulfill({ json: { embeddable: true, checked: true, reason: "" } });
  });

  await page.goto("/");
  const sync = lastSync(page, (s) => s.visible !== "");
  await openLinkOf(page, "Play The Fool", "Link");

  const state = await sync;
  expect(state.visible).toBe(CHORDIFY);
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(conferiu).toBe(false);
});
