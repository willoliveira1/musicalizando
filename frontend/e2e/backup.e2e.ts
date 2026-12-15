import fs from "node:fs";
import { test, expect, TEST_SERVER } from "./fixtures";

test("sem pasta configurada mostra alerta e nenhum backup", async ({ page }) => {
  await page.goto("/#/configuracoes");

  await expect(page.getByText("Backup não configurado — seus dados existem só neste PC.")).toBeVisible();
  await expect(page.getByText("Nenhum backup ainda")).toBeVisible();
});

test("escolher pasta define o diretório e esconde o alerta", async ({ page }) => {
  await page.goto("/#/configuracoes");

  await page.getByRole("button", { name: "Escolher pasta…" }).click();

  // A pasta de teste virou musicalizando-e2e\t<worker>\backups: cada worker do
  // Playwright tem a sua, para rodarem em paralelo (Etapa 28).
  await expect(page.getByText(/musicalizando-e2e[\\/]t\d+[\\/]backups/)).toBeVisible();
  await expect(page.getByText("Backup não configurado — seus dados existem só neste PC.")).not.toBeVisible();
});

test("fazer backup agora cria um arquivo e aparece na tabela de restauração", async ({ page, request }) => {
  const chooseDirRes = await request.post(`${TEST_SERVER}/api/backup/choose-dir`);
  expect(chooseDirRes.ok()).toBeTruthy();

  await page.goto("/#/configuracoes");

  await page.getByRole("button", { name: "Fazer backup agora" }).click();

  await expect(page.getByText("Backup criado")).toBeVisible();
  await expect(page.getByText(/Último backup: .+· data-.+\.db/)).toBeVisible();
  await expect(page.locator("table tbody tr")).toHaveCount(1);
});

test("restaurar um backup prepara a restauração e reinicia o app", async ({ page, request }) => {
  const chooseDirRes = await request.post(`${TEST_SERVER}/api/backup/choose-dir`);
  expect(chooseDirRes.ok()).toBeTruthy();
  const runRes = await request.post(`${TEST_SERVER}/api/backup/run`);
  expect(runRes.ok()).toBeTruthy();

  await page.goto("/#/configuracoes");

  await page.locator("table tbody tr").first().getByRole("button", { name: "Restaurar" }).click();

  const confirmDialog = page.getByRole("dialog", { name: "Restaurar backup" });
  await expect(confirmDialog).toBeVisible();
  await expect(confirmDialog.getByText(/Os dados atuais serão substituídos/)).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Restaurar" }).click();

  const successDialog = page.getByRole("dialog", { name: "Backup preparado" });
  await expect(successDialog).toBeVisible();
  await expect(successDialog.getByText("Backup preparado. O aplicativo precisa reiniciar.")).toBeVisible();

  const [restartReq] = await Promise.all([
    page.waitForRequest((req) => req.url().includes("/api/desktop/restart") && req.method() === "POST"),
    successDialog.getByRole("button", { name: "Reiniciar agora" }).click(),
  ]);
  expect(restartReq).toBeTruthy();
});

test("pasta de backup removida mostra alerta vermelho", async ({ page, request }) => {
  const chooseDirRes = await request.post(`${TEST_SERVER}/api/backup/choose-dir`);
  expect(chooseDirRes.ok()).toBeTruthy();

  const statusRes = await request.get(`${TEST_SERVER}/api/backup`);
  const status = await statusRes.json();
  fs.rmSync(status.dir, { recursive: true });

  await page.goto("/#/configuracoes");

  await page.getByRole("button", { name: "Fazer backup agora" }).click();

  await expect(page.getByText(/Pasta de backup não encontrada/)).toBeVisible();
});
