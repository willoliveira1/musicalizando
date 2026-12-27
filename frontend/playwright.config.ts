import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts", // .e2e.ts para o Vitest não pegar esses arquivos
  // Cada worker tem o seu banco dentro do mesmo testserver (ele separa pelo
  // cabeçalho X-Test-Tenant), então dá para rodar em paralelo. Em série a
  // bateria levava ~10 min (Etapa 28).
  workers: 4,
  fullyParallel: true,
  // Gravar o trace de todo teste dobrava o tempo da bateria (Etapa 32). Agora
  // o teste que falha roda de novo uma vez, gravando; se passar na segunda, o
  // relatório o marca como "flaky" — instável, e tem de ser avisado.
  retries: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4011",
    channel: "msedge",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "on-first-retry",
  },
  webServer: [
    {
      // -ldflags=-w gera outro binário: o Smart App Control deste PC barra o
      // executável de sempre ("política de Controle de Aplicativo bloqueou").
      command: "go run -ldflags=-w ./cmd/testserver -addr 127.0.0.1:4010",
      cwd: "..",
      url: "http://127.0.0.1:4010/api/health",
      timeout: 180_000, // a 1ª compilação do SQLite demora
      reuseExistingServer: false,
    },
    {
      // O app compilado (Etapa 32): o build leva ~8 s, uma vez por bateria.
      command: "npx vite build --mode e2e --logLevel warn && npx vite preview --mode e2e",
      url: "http://127.0.0.1:4011",
      env: { WAILS_VITE_PORT: "4011" },
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
