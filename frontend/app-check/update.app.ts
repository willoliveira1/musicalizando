import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { test, expect, EXE, ROOT_DIR, launch, connectApp, readAppLog } from "./fixtures";

// Atualização pelo próprio app (Etapa 31), no app de verdade: um servidor
// local faz o papel do GitHub e publica uma "versão 99.0.0" — o mesmo código,
// compilado dizendo ser outra versão — com o patch gerado pelo cmd/makepatch.
// O app em teste roda de uma cópia "instalada" numa pasta temporária, nunca
// do bin\.

const REPO_ROOT = path.resolve("..");
const WORK = path.join(ROOT_DIR, "update-release");
const NEW_VERSION = "99.0.0";

let currentVersion = "";
let patchName = "";
let server: http.Server;
let serverURL = "";
let requested: string[] = [];
let semPatch = false; // o segundo caso tira o patch da release

function run(cmd: string, args: string[]) {
  return execFileSync(cmd, args, { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

// Mata pelo caminho do .exe: o app reiniciado não é filho do teste, e matar
// pelo nome derrubaria o Musicalizando de verdade do usuário.
function killByPath(exePath: string) {
  const alvo = exePath.replace(/'/g, "''");
  execFileSync("powershell", [
    "-NoProfile",
    "-Command",
    `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${alvo}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`,
  ]);
}

async function freePort(): Promise<number> {
  const s = net.createServer();
  await new Promise<void>((resolve) => s.listen(0, "127.0.0.1", resolve));
  const { port } = s.address() as net.AddressInfo;
  await new Promise<void>((resolve) => s.close(() => resolve()));
  return port;
}

function releasesJSON() {
  const asset = (name: string) => ({
    name,
    browser_download_url: `${serverURL}/files/${name}`,
    size: fs.statSync(path.join(WORK, "release", name)).size,
  });
  const assets = [asset("musicalizando.exe"), asset(`update-${NEW_VERSION}.json`)];
  if (!semPatch) assets.push(asset(patchName));
  return [
    {
      tag_name: `v${NEW_VERSION}`,
      body: `## ${NEW_VERSION} — 2026-12-31\n\n- Novidade simulada da 99.0.0`,
      draft: false,
      prerelease: false,
      published_at: "2026-12-31T10:00:00Z",
      assets,
    },
  ];
}

test.beforeAll(async () => {
  test.setTimeout(600_000);
  if (!fs.existsSync(EXE)) throw new Error(`App não encontrado em ${EXE}. Rode "wails3 build" antes.`);

  currentVersion = execFileSync(EXE, ["--self-test"], { encoding: "utf8" }).trim().replace("musicalizando ", "");
  patchName = `musicalizando-${currentVersion}-to-${NEW_VERSION}.patch`;

  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(path.join(WORK, "release"), { recursive: true });

  // A "versão nova": o mesmo código, dizendo ser a 99.0.0.
  const novoExe = path.join(WORK, "v99", "musicalizando.exe");
  run("go", [
    "build",
    "-tags",
    "production",
    "-trimpath",
    "-buildvcs=false",
    `-ldflags=-w -s -H windowsgui -X musicalizando/internal/version.Version=${NEW_VERSION}`,
    "-o",
    novoExe,
    ".",
  ]);
  fs.copyFileSync(novoExe, path.join(WORK, "release", "musicalizando.exe"));

  const makepatch = path.join(WORK, "makepatch.exe");
  run("go", ["build", "-o", makepatch, "./cmd/makepatch"]);
  const saida = run(makepatch, [
    "-new", path.join(WORK, "release", "musicalizando.exe"),
    "-version", NEW_VERSION,
    "-old", EXE,
    "-old-version", currentVersion,
    "-out", path.join(WORK, "release"),
  ]);
  console.log(saida.trim());

  server = http.createServer((req, res) => {
    requested.push(req.url ?? "");
    if (req.url?.startsWith("/repos/willoliveira1/musicalizando/releases")) {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(releasesJSON()));
      return;
    }
    const m = req.url?.match(/^\/files\/([\w.-]+)$/);
    const file = m && path.join(WORK, "release", m[1]);
    if (file && fs.existsSync(file) && !(semPatch && m[1] === patchName)) {
      res.end(fs.readFileSync(file));
      return;
    }
    res.statusCode = 404;
    res.end();
  });
  const port = await freePort();
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  serverURL = `http://127.0.0.1:${port}`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
});

async function atualizarPeloApp(caso: string, esperaTexto: RegExp) {
  test.setTimeout(240_000);
  requested = [];

  const base = path.join(ROOT_DIR, `update-${caso}-${Date.now()}`);
  const installed = path.join(base, "install", "musicalizando.exe");
  const dataDir = path.join(base, "data");
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  // UPDATE_BASE_EXE: parte de outro .exe (ex.: uma versão publicada antiga, que
  // reinicia sem o --esperar-processo) em vez do bin\\musicalizando.exe.
  fs.copyFileSync(process.env.UPDATE_BASE_EXE ?? EXE, installed);

  const first = await launch(dataDir, { exe: installed, env: { MUSICALIZANDO_UPDATE_URL: serverURL } });
  let browser = first.browser;
  try {
    const page = first.page;
    await page.evaluate(() => (location.hash = "#/configuracoes"));

    // A verificação da abertura já achou a versão nova.
    await expect(page.getByText(`Versão ${NEW_VERSION} disponível`)).toBeVisible();
    await expect(page.getByText(esperaTexto)).toBeVisible();
    await expect(page.getByText("Novidade simulada da 99.0.0")).toBeVisible();

    const saiu = new Promise((r) => first.proc.once("exit", r));
    await page.getByRole("button", { name: "Atualizar e reiniciar" }).click();
    await expect(page.getByText("Reiniciando…", { exact: true })).toBeVisible({ timeout: 120_000 });
    await saiu;
    await browser.close().catch(() => {});

    // O app que abriu sozinho é a versão nova.
    const again = await connectApp(first.port, 60_000);
    browser = again.browser;
    await again.page.evaluate(() => (location.hash = "#/configuracoes"));
    await expect(again.page.getByText(`Musicalizando, versão ${NEW_VERSION}`)).toBeVisible();
    await expect(again.page.getByText("Você está na versão mais recente.")).toBeVisible();
    // O novo esperou o antigo fechar antes de abrir: pelo --esperar-processo
    // ou, reiniciado por uma versão que não o passa, pela sobra do .exe antigo.
    if (!process.env.UPDATE_BASE_EXE) expect(readAppLog(dataDir)).toMatch(/msg="reinício: processo anterior" .*pid=\d+ fechou=true/);

    expect(fs.readFileSync(installed).equals(fs.readFileSync(path.join(WORK, "release", "musicalizando.exe")))).toBe(
      true,
    );
    // A sobra do .exe antigo some depois que o processo antigo fecha.
    await expect.poll(() => fs.existsSync(path.join(base, "install", "musicalizando-antigo.exe")), {
      timeout: 60_000,
    }).toBe(false);
    expect(fs.readdirSync(path.join(base, "install"))).toEqual(["musicalizando.exe"]);
  } catch (err) {
    await test.info().attach("app.log", { body: readAppLog(dataDir), contentType: "text/plain" });
    throw err;
  } finally {
    await browser.close().catch(() => {});
    killByPath(installed);
    first.proc.kill();
  }
}

test("atualiza por patch e abre a versão nova", async () => {
  semPatch = false;
  await atualizarPeloApp("patch", /só com o que mudou/);

  expect(requested).toContain(`/files/${patchName}`);
  expect(requested).not.toContain("/files/musicalizando.exe");
});

test("sem patch na release, baixa o app inteiro", async () => {
  semPatch = true;
  await atualizarPeloApp("full", /o aplicativo inteiro/);

  expect(requested).toContain("/files/musicalizando.exe");
  expect(requested).not.toContain(`/files/${patchName}`);
});

