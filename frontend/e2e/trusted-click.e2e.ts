import { test, expect } from "./fixtures";
import { MAX_TRIES, PENDING_ATTR, pendingClickExpression } from "../src/lib/sites/trustedClick";

// A expressão que acha o que clicar roda dentro do site, então o que vale é o
// comportamento dela num navegador de verdade — com layout e elementFromPoint
// reais (Etapa 29). Aqui ela é avaliada numa página montada para o teste.

const EXPR = pendingClickExpression();

async function montar(page: import("@playwright/test").Page, html: string) {
  await page.goto("/");
  await page.evaluate((corpo) => {
    const caixa = document.createElement("div");
    caixa.id = "palco";
    caixa.style.cssText = "position:fixed;left:40px;top:60px;z-index:99999;background:#fff";
    caixa.innerHTML = corpo;
    document.body.appendChild(caixa);
  }, html);
}

test("sem nada marcado, não há o que clicar", async ({ page }) => {
  await montar(page, `<a href="#">continuar</a>`);
  expect(await page.evaluate(EXPR)).toBeNull();
});

test("devolve o centro do elemento marcado", async ({ page }) => {
  await montar(page, `<a ${PENDING_ATTR}="0" href="#" style="display:block;width:120px;height:20px">continuar</a>`);

  const ponto = (await page.evaluate(EXPR)) as { x: number; y: number };
  const caixa = (await page.locator(`[${PENDING_ATTR}]`).boundingBox())!;
  expect(ponto.x).toBeCloseTo(caixa.x + caixa.width / 2, 0);
  expect(ponto.y).toBeCloseTo(caixa.y + caixa.height / 2, 0);
});

test("elemento escondido não vira clique", async ({ page }) => {
  await montar(page, `<a ${PENDING_ATTR}="0" href="#" style="display:none">continuar</a>`);
  expect(await page.evaluate(EXPR)).toBeNull();
});

// Clicar por coordenada é clicar no que estiver lá: se algo cobriu o link, o
// clique iria para a outra coisa.
test("elemento coberto por outro não vira clique", async ({ page }) => {
  await montar(
    page,
    `<a ${PENDING_ATTR}="0" href="#" style="display:block;width:120px;height:20px">continuar</a>
     <div style="position:fixed;left:0;top:0;width:100vw;height:100vh;background:rgba(0,0,0,.5)"></div>`,
  );
  expect(await page.evaluate(EXPR)).toBeNull();
});

test("o clique vale quando o ponto cai num filho do elemento marcado", async ({ page }) => {
  await montar(page, `<a ${PENDING_ATTR}="0" href="#" style="display:block;width:120px;height:20px"><span>continuar</span></a>`);
  expect(await page.evaluate(EXPR)).not.toBeNull();
});

test("depois de insistir, desiste e desmarca", async ({ page }) => {
  await montar(page, `<a ${PENDING_ATTR}="0" href="#" style="display:block;width:120px;height:20px">continuar</a>`);

  for (let i = 0; i < MAX_TRIES; i++) {
    expect(await page.evaluate(EXPR)).not.toBeNull();
  }
  expect(await page.evaluate(EXPR)).toBeNull();
  await expect(page.locator(`[${PENDING_ATTR}]`)).toHaveCount(0);
});
