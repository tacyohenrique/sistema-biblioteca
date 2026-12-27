import { describe, expect, test } from "vitest";
import { abrirTela, admin, leitor, rotasPadrao, segurar } from "./tela.js";

describe("carregamento", () => {
  test("mostra que está carregando em vez de zero", async () => {
    const rotas = rotasPadrao();
    const lenta = segurar(rotas["/livros"]);
    rotas["/livros"] = lenta.rota;
    const tela = await abrirTela({ chave: admin.email, rotas });
    await tela.esperar(() => tela.visivel("#app"));
    expect(tela.$("#statBooks").textContent).toBe("Carregando");
    expect(tela.$("#featuredBooks").textContent).toContain("Carregando livros");
    expect(tela.document.querySelectorAll("#featuredBooks .esqueleto")).toHaveLength(4);
    expect(tela.$("#loansList").textContent).toContain("Carregando");

    lenta.soltar();
    await tela.esperar(() => tela.$("#statBooks").textContent === "2");
    expect(tela.document.querySelector(".esqueleto")).toBeNull();
  });

  test("se a API falhar, não mostra zero nem fica carregando para sempre", async () => {
    const rotas = rotasPadrao();
    rotas["/livros"] = () => { throw new TypeError("Failed to fetch"); };
    const tela = await abrirTela({ chave: admin.email, rotas });
    await tela.esperar(() => tela.visivel("#avisoServidor"));
    expect(tela.$("#statBooks").textContent).toBe("—");
    expect(tela.$("#catalogGrid").textContent).toContain("Não foi possível carregar os livros");
  });
});

describe("acervo vazio", () => {
  const vazio = () => ({ ...rotasPadrao(), "/livros": () => [], "/emprestimos": () => [], "/dashboard": () => ({ livros: 0, disponiveis: 0, alunos: 0, emprestimos: 0 }) });

  test("a equipe recebe o caminho para cadastrar", async () => {
    const tela = await abrirTela({ chave: admin.email, rotas: vazio() });
    await tela.esperar(() => tela.$("#featuredBooks").textContent.includes("Nenhum livro cadastrado"));
    tela.$("#featuredBooks [data-cadastrar]").click();
    expect(tela.visivel("#page-livros")).toBe(true);
  });

  test("o leitor só recebe a explicação", async () => {
    const tela = await abrirTela({ chave: leitor.email, rotas: vazio() });
    await tela.esperar(() => tela.$("#featuredBooks").textContent.includes("ainda não tem livros"));
    expect(tela.$("[data-cadastrar]")).toBeNull();
  });
});

test("singular e plural escritos por inteiro", async () => {
  const rotas = rotasPadrao();
  const [um, tres] = rotas["/livros"]();
  rotas["/livros"] = () => [{ ...um, disponiveis: 1 }, tres];
  const tela = await abrirTela({ chave: admin.email, rotas });
  await tela.esperar(() => tela.$("#activeLoansCount").textContent === "1 ativo");
  const selos = [...tela.document.querySelectorAll("#catalogGrid .badge")].map((selo) => selo.textContent);
  expect(selos).toEqual(["1 disponível", "3 disponíveis"]);
  expect(tela.document.body.textContent).not.toMatch(/\((is|s|es)\)/);
});
