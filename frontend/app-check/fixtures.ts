import { test as base, expect, chromium, type Browser, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import path from "node:path";

// Rodar a partir de frontend/ (npm run test:app).
const EXE = path.resolve("..", "bin", "musicalizando.exe");
// Uma pasta por teste: os processos do WebView2 ainda seguram arquivos por um
// instante depois que o app fecha, então as antigas são apagadas quando der.
const ROOT_DIR = path.join(os.tmpdir(), "musicalizando-app-check");
// Uma porta por execução: a instância anterior pode demorar a soltar a dela.
async function freePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as net.AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

export type AppHandle = {
  page: Page;
  // Conteúdo atual do log do app (Go e tela, source=front).
  readLog: () => string;
  // Chama a API do app de dentro da página (http://wails.localhost/api/...).
  api: <T = unknown>(method: string, apiPath: string, body?: unknown) => Promise<{ status: number; body: T }>;
  // Fecha e abre o app de novo com os mesmos dados.
  restart: () => Promise<void>;
};

async function launch(dataDir: string): Promise<{ proc: ChildProcess; browser: Browser; page: Page }> {
  const port = await freePort();
  const proc = spawn(EXE, [], {
    env: { ...process.env, MUSICALIZANDO_DATA_DIR: dataDir, MUSICALIZANDO_REMOTE_DEBUG_PORT: String(port) },
    stdio: "ignore",
  });
  const deadline = Date.now() + 30_000;
  const wait = () => new Promise((r) => setTimeout(r, 300));
  let browser: Browser | undefined;
  while (!browser) {
    try {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    } catch (err) {
      if (Date.now() > deadline) {
        proc.kill();
        throw err;
      }
      await wait();
    }
  }
  // A página começa em about:blank e só depois vai para a tela do app.
  for (;;) {
    const page = browser.contexts()[0]?.pages().find((p) => p.url().startsWith("http://wails.localhost"));
    if (page) {
      await page.getByRole("navigation").waitFor();
      return { proc, browser, page };
    }
    if (Date.now() > deadline) {
      await close(proc, browser);
      throw new Error("A tela do app não abriu em 30 s");
    }
    await wait();
  }
}

async function close(proc: ChildProcess, browser: Browser) {
  await browser.close().catch(() => {});
  const exited = new Promise((r) => proc.once("exit", r));
  proc.kill();
  await exited;
}

// Todo o log do app (Go e tela) desta pasta de dados.
function readAppLog(dataDir: string): string {
  const logsDir = path.join(dataDir, "logs");
  if (!fs.existsSync(logsDir)) return "";
  return fs
    .readdirSync(logsDir)
    .filter((name) => name.endsWith(".log"))
    .sort()
    .map((name) => fs.readFileSync(path.join(logsDir, name), "utf8"))
    .join("");
}

export const test = base.extend<{ app: AppHandle }>({
  app: async ({}, use, testInfo) => {
    if (!fs.existsSync(EXE)) {
      throw new Error(`App não encontrado em ${EXE}. Rode "wails3 build" antes.`);
    }
    for (const old of fs.existsSync(ROOT_DIR) ? fs.readdirSync(ROOT_DIR) : []) {
      try {
        fs.rmSync(path.join(ROOT_DIR, old), { recursive: true, force: true });
      } catch {
        // ainda em uso; fica para a próxima
      }
    }
    const dataDir = path.join(ROOT_DIR, `${Date.now()}`);

    let current = await launch(dataDir);
    const handle: AppHandle = {
      page: current.page,
      readLog: () => readAppLog(dataDir),
      api: (method, apiPath, body) =>
        handle.page.evaluate(
          async ({ method, apiPath, body }) => {
            const res = await fetch(`/api${apiPath}`, {
              method,
              headers: body === undefined ? undefined : { "Content-Type": "application/json" },
              body: body === undefined ? undefined : JSON.stringify(body),
            });
            return { status: res.status, body: res.status === 204 ? null : await res.json() };
          },
          { method, apiPath, body },
        ),
      restart: async () => {
        await close(current.proc, current.browser);
        current = await launch(dataDir);
        handle.page = current.page;
      },
    };

    await use(handle);
    await close(current.proc, current.browser);
    if (testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach("app.log", { body: readAppLog(dataDir), contentType: "text/plain" });
    }
  },
});

export { expect };
