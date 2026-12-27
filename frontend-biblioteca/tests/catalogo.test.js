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

describe("orientação ao leitor", () => {
  const abrirLivro = (tela, id) => { tela.$(`#catalogGrid .abrir-livro[data-id='${id}']`).click(); return tela.$("#modalContent").textContent; };

  test("livro disponível manda para o balcão", async () => {
    const tela = await abrirTela({ chave: leitor.email });
    await tela.esperar(() => tela.$("#catalogGrid .abrir-livro[data-id='11']"));
    const texto = abrirLivro(tela, 11);
    expect(texto).toContain("peça no balcão da biblioteca");
    expect(texto).not.toContain("própria conta");
  });

  test("livro emprestado mostra a data de volta, sem dizer com quem está", async () => {
    const tela = await abrirTela({ chave: leitor.email });
    await tela.esperar(() => tela.$("#catalogGrid .abrir-livro[data-id='10']"));
    const texto = abrirLivro(tela, 10);
    expect(texto).toContain("Previsão de volta: 09/03/2030");
    expect(texto).not.toContain("Leitor Dois");
  });

  test("devolução atrasada não promete data que já passou", async () => {
    const rotas = rotasPadrao();
    const [emprestado] = rotas["/livros"]();
    rotas["/livros"] = () => [{ ...emprestado, previsao_devolucao: "2020-01-10" }];
    const tela = await abrirTela({ chave: leitor.email, rotas });
    await tela.esperar(() => tela.$("#catalogGrid .abrir-livro[data-id='10']"));
    const texto = abrirLivro(tela, 10);
    expect(texto).toContain("atrasada");
    expect(texto).not.toContain("2020");
  });

  test("a Ajuda muda com o perfil", async () => {
    const tela = await abrirTela({ chave: leitor.email });
    await tela.esperar(() => tela.visivel("#app"));
    const lista = (perfil) => tela.$(`[data-ajuda='${perfil}']`).classList.contains("hidden");
    expect([lista("leitor"), lista("equipe")]).toEqual([false, true]);
    tela.$("#logoutBtn").click();
    tela.entrar(admin);
    await tela.esperar(() => tela.visivel("#app"));
    expect([lista("leitor"), lista("equipe")]).toEqual([true, false]);
  });
});

describe("teclado e leitor de tela", () => {
  test("cada livro é um botão, e a janela devolve o foco para ele ao fechar", async () => {
    const tela = await abrirTela({ chave: admin.email });
    await tela.esperar(() => tela.$("#catalogGrid .abrir-livro"));
    tela.$("[data-page='catalogo']").click();
    const livro = tela.$("#catalogGrid .abrir-livro[data-id='11']");
    livro.focus();
    livro.click();
    expect(tela.$("#bookModal").open).toBe(true);
    expect(tela.$("#modalTitulo").textContent).toBe("Vidas Secas");
    tela.$("#closeModal").click();
    expect(tela.$("#bookModal").open).toBe(false);
    expect(tela.document.activeElement).toBe(livro);
  });

  test("menu, busca e filtro têm nome", async () => {
    const tela = await abrirTela({ chave: admin.email });
    const nomes = [...tela.document.querySelectorAll(".nav-item span:not([aria-hidden])")].map((nome) => nome.textContent);
    expect(nomes).toEqual(["Início", "Catálogo", "Cadastrar livro", "Alunos", "Empréstimos", "Ajuda", "Sair"]);
    expect(tela.$("#searchInput").getAttribute("aria-label")).toBeTruthy();
    expect(tela.$("#categoryFilter").getAttribute("aria-label")).toBeTruthy();
  });
});
