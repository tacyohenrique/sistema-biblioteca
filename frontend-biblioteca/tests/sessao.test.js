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
