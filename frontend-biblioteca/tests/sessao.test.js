import { describe, expect, test } from "vitest";
import { abrirTela, admin, leitor, outroLeitor, rotasPadrao, segurar } from "./tela.js";

const pausa = (ms = 30) => new Promise((resolve) => { setTimeout(resolve, ms); });

describe("sair da conta", () => {
  test("apaga livros, alunos e empréstimos da tela", async () => {
    const tela = await abrirTela({ chave: admin.email });
    await tela.esperar(() => tela.$("#loansList").textContent.includes(outroLeitor.nome));
    await tela.esperar(() => tela.$("#studentsList").textContent.includes(leitor.email));

    tela.$("#logoutBtn").click();

    expect(tela.visivel("#loginScreen")).toBe(true);
    expect(tela.visivel("#app")).toBe(false);
    expect(tela.window.localStorage.getItem("bibliotecaToken")).toBeNull();
    const texto = tela.document.body.innerHTML;
    for (const dado of [leitor.nome, leitor.email, outroLeitor.nome, admin.email, "Dom Casmurro"]) {
      expect(texto).not.toContain(dado);
    }
  });

  test("quem entra depois só vê os próprios dados, mesmo com a rede lenta", async () => {
    const tela = await abrirTela({ chave: admin.email });
    await tela.esperar(() => tela.$("#loansList").textContent.includes(outroLeitor.nome));
    tela.$("#logoutBtn").click();

    const lenta = segurar(rotasPadrao()["/livros"]);
    tela.rotas["/livros"] = lenta.rota;
    tela.entrar(leitor);
    await tela.esperar(() => tela.visivel("#app"));
    tela.$("[data-page='emprestimos']").click();
    expect(tela.$("#loansList").textContent).not.toContain(outroLeitor.nome);

    lenta.soltar();
    await tela.esperar(() => tela.pedidos.includes("/emprestimos/me"));
    await pausa();
    expect(tela.document.body.innerHTML).not.toContain(outroLeitor.nome);
  });

  test("resposta atrasada da conta anterior é descartada", async () => {
    const rotas = rotasPadrao();
    const lenta = segurar(rotas["/emprestimos"]);
    rotas["/emprestimos"] = lenta.rota;
    const tela = await abrirTela({ chave: admin.email, rotas });
    await tela.esperar(() => tela.pedidos.includes("/emprestimos"));

    tela.$("#logoutBtn").click();
    tela.entrar(leitor);
    await tela.esperar(() => tela.pedidos.includes("/emprestimos/me"));
    lenta.soltar();
    await pausa();

    expect(tela.$("#loansList").textContent).not.toContain("Exemplar");
    expect(tela.$("#loansList").textContent).not.toContain("Dom Casmurro");
    expect(tela.$("#userEmail").textContent).toBe(leitor.email);
  });
});

describe("sessão vencida e servidor fora do ar", () => {
  const vencida = () => ({ status: 401, detail: "Token inválido ou expirado" });
  const foraDoAr = () => { throw new TypeError("Failed to fetch"); };
  const digitar = (tela, id, valor) => { tela.$(id).value = valor; };

  test("chave vencida leva para a entrada com aviso", async () => {
    const tela = await abrirTela({ chave: "vencida" });
    await tela.esperar(() => tela.visivel("#avisoLogin"));
    expect(tela.visivel("#loginScreen")).toBe(true);
    expect(tela.$("#avisoLogin").textContent).toContain("Sua sessão terminou");
    expect(tela.window.localStorage.getItem("bibliotecaToken")).toBeNull();
  });

  test("servidor fora do ar ao abrir mantém a conta e deixa tentar de novo", async () => {
    const rotas = rotasPadrao();
    const perfil = rotas["/auth/me"];
    rotas["/auth/me"] = foraDoAr;
    const tela = await abrirTela({ chave: admin.email, rotas });
    await tela.esperar(() => tela.visivel("#semServidor"));
    expect(tela.visivel("#loginScreen")).toBe(false);
    expect(tela.window.localStorage.getItem("bibliotecaToken")).toBe(admin.email);

    rotas["/auth/me"] = perfil;
    tela.$("#semServidorTentar").click();
    await tela.esperar(() => tela.visivel("#app"));
    expect(tela.$("#userEmail").textContent).toBe(admin.email);
  });

  test("resposta 502 do Nginx também conta como servidor fora do ar", async () => {
    const rotas = rotasPadrao();
    rotas["/livros"] = () => ({ status: 502 });
    const tela = await abrirTela({ chave: admin.email, rotas });
    await tela.esperar(() => tela.visivel("#avisoServidor"));
    expect(tela.visivel("#app")).toBe(true);

    rotas["/livros"] = rotasPadrao()["/livros"];
    tela.$("#avisoServidorTentar").click();
    await tela.esperar(() => !tela.visivel("#avisoServidor"));
    expect(tela.$("#catalogGrid").textContent).toContain("Dom Casmurro");
  });

  test("formulário digitado volta para a mesma conta, sem a senha", async () => {
    const tela = await abrirTela({ chave: admin.email });
    await tela.esperar(() => tela.$("#studentsList").textContent.includes(leitor.email));
    tela.$("[data-page='alunos']").click();
    digitar(tela, "#studentName", "Aluno de Teste");
    digitar(tela, "#studentEmail", "aluno@example.com");
    digitar(tela, "#studentPassword", "segredo1");

    const usuarios = tela.rotas["/usuarios"];
    tela.rotas["/usuarios"] = vencida;
    tela.$("#studentForm").dispatchEvent(new tela.window.Event("submit", { cancelable: true, bubbles: true }));
    await tela.esperar(() => tela.visivel("#avisoLogin"));
    expect(tela.$("#avisoLogin").textContent).toContain("volta quando entrar com a mesma conta");
    expect(tela.$("#studentName").value).toBe("");

    tela.rotas["/usuarios"] = usuarios;
    tela.entrar(admin);
    await tela.esperar(() => tela.visivel("#page-alunos"));
    expect(tela.$("#studentName").value).toBe("Aluno de Teste");
    expect(tela.$("#studentPassword").value).toBe("");
  });

  test("formulário digitado não aparece para outra conta", async () => {
    const tela = await abrirTela({ chave: admin.email });
    await tela.esperar(() => tela.$("#studentsList").textContent.includes(leitor.email));
    digitar(tela, "#bookTitle", "Rascunho do acervo");
    tela.rotas["/categorias"] = vencida;
    digitar(tela, "#bookAuthor", "Autora");
    digitar(tela, "#bookCategory", "Romance");
    tela.$("#bookForm").dispatchEvent(new tela.window.Event("submit", { cancelable: true, bubbles: true }));
    await tela.esperar(() => tela.visivel("#avisoLogin"));

    tela.entrar(leitor);
    await tela.esperar(() => tela.visivel("#app"));
    expect(tela.$("#bookTitle").value).toBe("");
    tela.$("#logoutBtn").click();
    tela.entrar(admin);
    await tela.esperar(() => tela.$("#userEmail").textContent === admin.email);
    expect(tela.$("#bookTitle").value).toBe("");
  });

  test("sair com formulário preenchido pergunta antes", async () => {
    const tela = await abrirTela({ chave: admin.email });
    await tela.esperar(() => tela.visivel("#app"));
    digitar(tela, "#bookTitle", "Ainda não salvei");
    const perguntas = [];
    tela.window.confirm = (texto) => { perguntas.push(texto); return perguntas.length > 1; };
    tela.$("#logoutBtn").click();
    expect(tela.visivel("#app")).toBe(true);
    tela.$("#logoutBtn").click();
    expect(tela.visivel("#loginScreen")).toBe(true);
    expect(perguntas).toHaveLength(2);
  });
});
