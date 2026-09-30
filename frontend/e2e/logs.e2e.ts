import type { APIRequestContext, Page, Request } from "@playwright/test";
import { test, expect, TEST_SERVER } from "./fixtures";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";

type Entry = { level: string; event: string; fields?: Record<string, unknown> };

const logEntries = (r: Request): Entry[] => {
  if (!r.url().includes("/api/logs") || r.method() !== "POST") return [];
  return (r.postDataJSON() as { entries: Entry[] }).entries;
};

// Espera um lote de logs com um evento que satisfaça match; devolve a entrada.
async function waitForLog(page: Page, event: string, match: (e: Entry) => boolean = () => true) {
  const found = (r: Request) => logEntries(r).find((e) => e.event === event && match(e));
  const req = await page.waitForRequest((r) => found(r) !== undefined);
  return found(req)!;
}

async function openCifraTab(page: Page, request: APIRequestContext) {
  await page.route("https://www.cifraclub.com.br/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<html><body><h1>cifra de teste</h1></body></html>" }),
  );
  const res = await request.post(`${TEST_SERVER}/api/songs`, {
    data: { title: "Wonderwall", artist: "Oasis", status: "learning", notes: "", links: [{ url: CIFRA }] },
  });
  expect(res.ok()).toBeTruthy();
  await page.goto("/");
  await page.locator("table tbody tr").filter({ hasText: "Wonderwall" }).getByRole("button", { name: "Cifra Club" }).click();
  // aria-selected só fica true quando a tela da aba está no ar: esperar apenas
  // a aba aparecer deixa o atalho chegar antes da rota #/aba e não fazer nada.
  await expect(page.getByRole("tab", { name: "Wonderwall — Cifra Club" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
}

test("abrir um link registra tab.open com o site e o modo", async ({ request, page }) => {
  const logged = waitForLog(page, "tab.open");
  await openCifraTab(page, request);

  expect((await logged).fields).toMatchObject({ url: CIFRA, provider: "cifraclub", mode: "embed", already_open: false });
});

test("Esc que fecha a aba registra o atalho e o motivo", async ({ request, page }) => {
  await openCifraTab(page, request);

  const shortcut = waitForLog(page, "shortcut", (e) => e.fields?.action === "closeTab");
  const closed = waitForLog(page, "tab.close");
  await page.keyboard.press("Escape");

  expect((await shortcut).fields).toMatchObject({ key: "escape", source: "page", focus_in_site: false });
  expect((await closed).fields).toMatchObject({ url: CIFRA, reason: "shortcut", key: "escape" });
});

test("Esc que não faz nada também é registrado, com o motivo", async ({ request, page }) => {
  await openCifraTab(page, request);
  await page.getByRole("link", { name: "Acordes" }).click();
  await expect(page.getByRole("heading", { name: "Acordes" })).toBeVisible();

  const shortcut = waitForLog(page, "shortcut");
  await page.keyboard.press("Escape");

  expect((await shortcut).fields).toMatchObject({ key: "escape", action: "none", on_site_view: false });
});

test("erro de JavaScript na tela vai para o log", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Repertório" })).toBeVisible();

  const logged = waitForLog(page, "js.error");
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("erro de teste");
    });
  });

  const entry = await logged;
  expect(entry.level).toBe("error");
  expect(entry.fields).toMatchObject({ message: "erro de teste" });
});

test("falha 500 da API vista pela tela vai para o log", async ({ page }) => {
  await page.route("**/api/songs?**", (route) =>
    route.fulfill({ status: 500, json: { error: { code: "internal", message: "Erro interno. Veja o log." } } }),
  );

  const logged = waitForLog(page, "api.failed");
  await page.goto("/");

  expect((await logged).fields).toMatchObject({ method: "GET", status: 500, code: "internal" });
});

test("se o envio de logs falhar, a tela segue e o próximo lote avisa", async ({ request, page }) => {
  // Backend respondendo erro ao envio de logs.
  await page.route("**/api/logs", (route) => route.fulfill({ status: 500, json: { error: { code: "internal" } } }));

  const failedSend = page.waitForResponse((r) => logEntries(r.request()).some((e) => e.event === "tab.open"));
  await openCifraTab(page, request);
  await failedSend;
  await page.unroute("**/api/logs");

  const notice = waitForLog(page, "log.send_failed");
  await page.getByRole("button", { name: "Recarregar aba" }).click();

  expect(((await notice).fields?.count as number) > 0).toBe(true);
  await expect(page.getByRole("tab", { name: "Wonderwall — Cifra Club" })).toBeVisible();
});

test("os eventos da tela entram no arquivo de log do Go", async ({ request, page, serverLog }) => {
  await openCifraTab(page, request);

  await expect.poll(() => serverLog.read()).toMatch(/msg=tab\.open run=\S+ source=front .*provider=cifraclub/);
});
