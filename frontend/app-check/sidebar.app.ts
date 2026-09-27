import { test, expect } from "./fixtures";

// O arrasto usa eventos de arrastar do próprio navegador; o WebView2 do app
// pode tratá-los diferente do Edge que roda os testes de interface. Aqui a
// prova é no app de verdade. (O "tato" do arrasto com o mouse de verdade é o
// que fica para o usuário dizer.)
test("no app de verdade, arrastar troca a ordem do menu", async ({ app }) => {
  const itens = app.page.getByRole("navigation").getByRole("link");
  await expect(itens).toHaveText(["Repertório", "Acordes", "Tablaturas", "Configurações"]);

  await app.page.dragAndDrop('[data-sidebar-item="tabs"]', '[data-sidebar-item="repertoire"]');
  await expect(itens).toHaveText(["Tablaturas", "Repertório", "Acordes", "Configurações"]);

  // A escolha ficou salva no banco do app, não só na tela.
  const salvo = await app.api<{ items: { id: string }[] }>("GET", "/settings/sidebar");
  expect(salvo.body.items.map((i) => i.id)).toEqual(["tabs", "repertoire", "chords"]);

  await app.restart();
  await expect(app.page.getByRole("navigation").getByRole("link")).toHaveText([
    "Tablaturas",
    "Repertório",
    "Acordes",
    "Configurações",
  ]);
});
