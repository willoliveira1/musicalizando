import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

// Atualização pelo GitHub (Etapa 31). O testserver não tem release nenhuma;
// as outras situações são simuladas com page.route.

const disponivel = {
  status: "available",
  current: "1.15.0",
  latest: "1.17.0",
  mode: "patch",
  downloadSize: 250 * 1024,
  canApply: true,
  releases: [
    { version: "1.17.0", date: "2026-12-22", changes: ["Novidade da dezessete"] },
    { version: "1.16.0", date: "2026-12-20", changes: ["Novidade da dezesseis"] },
  ],
};

async function simularStatus(page: Page, body: object) {
  await page.route("**/api/update", (route) => route.fulfill({ json: body }));
}

test("sem versão nova: sem selo, e Sobre diz que está em dia", async ({ page }) => {
  await page.goto("/#/configuracoes");

  await expect(page.getByText("Você está na versão mais recente.")).toBeVisible();
  await expect(page.getByLabel("Nova versão disponível")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Atualizar e reiniciar" })).toHaveCount(0);
});

test("versão nova: selo na barra lateral leva às novidades e ao botão", async ({ page }) => {
  await simularStatus(page, disponivel);
  await page.goto("/");

  await page.getByLabel("Nova versão disponível").click();

  await expect(page).toHaveURL(/#\/configuracoes/);
  // Chega já rolado até Atualizações: o botão está à vista, sem rolar.
  await expect(page.getByRole("button", { name: "Atualizar e reiniciar" })).toBeInViewport();
  await expect(page.getByText("Versão 1.17.0 disponível")).toBeVisible();
  await expect(page.getByText("Download de 250 KB, só com o que mudou.")).toBeVisible();
  // As novidades de todas as versões puladas.
  await expect(page.getByText("Novidade da dezessete")).toBeVisible();
  await expect(page.getByText("Novidade da dezesseis")).toBeVisible();
  await expect(page.getByRole("button", { name: "Atualizar e reiniciar" })).toBeVisible();
});

test("selo também aparece com a barra lateral recolhida", async ({ page }) => {
  await simularStatus(page, disponivel);
  await page.goto("/");
  await expect(page.getByLabel("Nova versão disponível")).toBeVisible();

  await page.getByRole("button", { name: "Minimizar menu" }).click();
  await expect(page.getByRole("link", { name: "Nova versão disponível" })).toBeVisible();
});

test("exceção: download do app inteiro mostra o tamanho real", async ({ page }) => {
  await simularStatus(page, { ...disponivel, mode: "full", downloadSize: 9.3 * 1024 * 1024 });
  await page.goto("/#/configuracoes");

  await expect(page.getByText("Download de 9,3 MB (o aplicativo inteiro).")).toBeVisible();
});

test("erro da verificação ao abrir fica quieto; o do botão aparece", async ({ page }) => {
  const erro = { status: "error", current: "1.15.0", canApply: true, message: "Sem conexão com o GitHub." };
  await simularStatus(page, erro);
  await page.route("**/api/update/check", (route) => route.fulfill({ json: erro }));
  await page.goto("/#/configuracoes");

  await expect(page.getByRole("button", { name: "Verificar atualizações" })).toBeVisible();
  await expect(page.getByText("Sem conexão com o GitHub.")).toHaveCount(0);

  await page.getByRole("button", { name: "Verificar atualizações" }).click();
  await expect(page.getByText("Sem conexão com o GitHub.")).toBeVisible();
});

test("Verificar atualizações mostra a versão nova encontrada", async ({ page }) => {
  // Como o backend: o que a verificação acha fica guardado e é o que o
  // GET /api/update passa a responder.
  let atual: object = { status: "current", current: "1.15.0", canApply: true };
  await page.route("**/api/update", (route) => route.fulfill({ json: atual }));
  await page.route("**/api/update/check", (route) => {
    atual = disponivel;
    return route.fulfill({ json: disponivel });
  });
  await page.goto("/#/configuracoes");
  await expect(page.getByText("Você está na versão mais recente.")).toBeVisible();

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/update/check") && r.method() === "POST"),
    page.getByRole("button", { name: "Verificar atualizações" }).click(),
  ]);
  expect(req.method()).toBe("POST");

  await expect(page.getByText("Versão 1.17.0 disponível")).toBeVisible();
  // O selo da barra lateral acompanha.
  await expect(page.getByLabel("Nova versão disponível")).toBeVisible();
});

test("Atualizar e reiniciar chama o backend e avisa que vai reiniciar", async ({ page }) => {
  await simularStatus(page, disponivel);
  await page.route("**/api/update/apply", (route) => route.fulfill({ json: { status: "restarting" } }));
  await page.goto("/#/configuracoes");

  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/update/apply") && r.method() === "POST"),
    page.getByRole("button", { name: "Atualizar e reiniciar" }).click(),
  ]);
  expect(req.method()).toBe("POST");

  await expect(page.getByText("Reiniciando…", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Atualizar e reiniciar" })).toBeDisabled();
});

test("falha ao atualizar mostra o motivo e deixa tentar de novo", async ({ page }) => {
  await simularStatus(page, disponivel);
  await page.route("**/api/update/apply", (route) =>
    route.fulfill({
      status: 409,
      json: { error: { code: "conflict", message: "O Windows bloqueou a versão nova." } },
    }),
  );
  await page.goto("/#/configuracoes");

  await page.getByRole("button", { name: "Atualizar e reiniciar" }).click();

  await expect(page.getByText("O Windows bloqueou a versão nova.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Atualizar e reiniciar" })).toBeEnabled();
});

test("no modo de desenvolvimento não oferece a troca", async ({ page }) => {
  await simularStatus(page, { ...disponivel, canApply: false });
  await page.goto("/#/configuracoes");

  await expect(page.getByText("Versão 1.17.0 disponível")).toBeVisible();
  await expect(page.getByText(/só funciona no app instalado/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Atualizar e reiniciar" })).toHaveCount(0);
});

// O backend de verdade (testserver, sem releases) responde a verificação.
test("Verificar atualizações sem release publicada", async ({ page, request }) => {
  const res = await request.post("http://127.0.0.1:4010/api/update/check");
  expect((await res.json()).status).toBe("current");

  await page.goto("/#/configuracoes");
  await page.getByRole("button", { name: "Verificar atualizações" }).click();
  await expect(page.getByText("Você está na versão mais recente.")).toBeVisible();
});
