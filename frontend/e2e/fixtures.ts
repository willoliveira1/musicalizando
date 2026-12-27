import { test as base, expect } from "@playwright/test";
import fs from "node:fs";

export const TEST_SERVER = "http://127.0.0.1:4010";

// Como o worker diz ao testserver qual banco é o dele (Etapa 28). Tem de bater
// com o TenantHeader do cmd/testserver.
const TENANT_HEADER = "X-Test-Tenant";
// De qual reset (de qual teste) é a requisição (Etapa 32). Tem de bater com o
// EpochHeader do cmd/testserver: ele recusa as de um teste que já acabou.
const EPOCH_HEADER = "X-Test-Epoch";

export type ServerLog = {
  // Linhas do log do testserver (inclui as da tela, source=front) desde o início do teste.
  read: () => string;
};

function readFrom(file: string, offset: number): string {
  if (!fs.existsSync(file)) return "";
  const size = fs.statSync(file).size;
  if (size <= offset) return "";
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    return buf.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}

export const test = base.extend<{ resetDb: number; serverLog: ServerLog }>({
  // Cada worker do Playwright fala com um banco só dele, pelo cabeçalho do
  // inquilino: é o que deixa os testes rodarem em paralelo sem um pisar no
  // banco do outro. Os cabeçalhos valem tanto para o que a página pede
  // (contexto do navegador) quanto para o que o teste pede direto (request).
  extraHTTPHeaders: async ({ extraHTTPHeaders, resetDb }, use, testInfo) => {
    await use({
      ...extraHTTPHeaders,
      [TENANT_HEADER]: String(testInfo.parallelIndex),
      // Salvamento atrasado deste teste, se chegar depois do reset do
      // próximo, é recusado em vez de pôr abas no banco dele.
      [EPOCH_HEADER]: String(resetDb),
    });
  },

  // Zera o banco antes de cada teste (fixture automática) e devolve a época
  // nova. Pelo fetch do Node, e não pelo request do Playwright, porque o
  // request já leva a época — que ainda não existe.
  resetDb: [
    async ({}, use, testInfo) => {
      const res = await fetch(`${TEST_SERVER}/__test/reset`, {
        method: "POST",
        headers: { [TENANT_HEADER]: String(testInfo.parallelIndex) },
      });
      expect(res.status).toBe(200);
      const { epoch } = (await res.json()) as { epoch: number };
      await use(epoch);
    },
    { auto: true },
  ],
  // Guarda onde o log estava antes do teste; se o teste falhar, anexa o
  // trecho do log daquele teste ao resultado (app.log).
  serverLog: [
    async ({ request }, use, testInfo) => {
      const res = await request.get(`${TEST_SERVER}/__test/log-offset`);
      const { file, offset } = (await res.json()) as { file: string; offset: number };
      await use({ read: () => readFrom(file, offset) });
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach("app.log", { body: readFrom(file, offset), contentType: "text/plain" });
      }
    },
    { auto: true },
  ],
});

export { expect };
