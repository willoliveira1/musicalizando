import { defineConfig } from "@playwright/test";

// Validação no app de verdade: abre o bin\agrega-musicas.exe (rode antes
// `wails3 build`) com a depuração do WebView2 ligada e controla a janela por
// dentro (CDP). Não usa mouse nem teclado do Windows. Usa os sites reais,
// então precisa de internet. Dados e perfil numa pasta temporária.
export default defineConfig({
  testDir: "./app-check",
  testMatch: "**/*.app.ts",
  workers: 1, // uma janela do app por vez
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 20_000 }, // sites reais demoram mais que os simulados
  reporter: "list",
});
