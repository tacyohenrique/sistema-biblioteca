// Abre a página de verdade (index.html + script.js) no jsdom, com uma API de mentira.
import fs from "node:fs";
import { JSDOM } from "jsdom";

const ler = (arquivo) => fs.readFileSync(new URL(`../${arquivo}`, import.meta.url), "utf8");
const html = ler("index.html").replace(/<script.*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
const script = ler("script.js");

export const admin = { id: 1, nome: "Administração", email: "admin@example.com", perfil: "ADMIN", ativo: true };
export const leitor = { id: 2, nome: "Leitora Um", email: "leitora@example.com", perfil: "LEITOR", ativo: true };
export const outroLeitor = { id: 3, nome: "Leitor Dois", email: "leitor2@example.com", perfil: "LEITOR", ativo: true };

export const livros = [
  { id: 10, titulo: "Dom Casmurro", autor: "Machado de Assis", categoria_id: 1, categoria_nome: "Romance", quantidade: 1, disponiveis: 0, previsao_devolucao: "2030-03-09" },
  { id: 11, titulo: "Vidas Secas", autor: "Graciliano Ramos", categoria_id: 1, categoria_nome: "Romance", quantidade: 3, disponiveis: 3 }
];

const emprestimo = { id: 50, usuario_id: 3, exemplar_id: 100, data_emprestimo: "2030-02-23", data_prevista_devolucao: "2030-03-09", status: "ATIVO", renovacoes: 0 };

// Cada conta usa o próprio e-mail como chave de acesso.
export function rotasPadrao(contas = [admin, leitor, outroLeitor]) {
  return {
    "/auth/login": ({ corpo }) => ({ access_token: corpo.get("username") }),
    "/auth/me": ({ chave }) => contas.find((conta) => conta.email === chave) ?? { status: 401, detail: "Token inválido ou expirado" },
    "/livros": () => livros,
    "/livros/10/exemplares": () => [{ id: 100, livro_id: 10, tombo: "L10-001", status: "EMPRESTADO" }],
    "/livros/11/exemplares": () => [{ id: 110, livro_id: 11, tombo: "L11-001", status: "DISPONIVEL" }],
    "/usuarios": () => contas,
    "/emprestimos": () => [emprestimo],
    "/emprestimos/me": () => [],
    "/dashboard": () => ({ livros: 2, disponiveis: 3, alunos: 2, emprestimos: 1 })
  };
}

export async function abrirTela({ chave, rotas = rotasPadrao() } = {}) {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost:8080/" });
  const { window } = dom;
  const { document } = window;

  // O jsdom ainda não tem janela modal; o navegador tem.
  window.HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
    this.dispatchEvent(new window.Event("close"));
  };

  const pedidos = [];
  window.fetch = async (url, { headers = {}, body } = {}) => {
    const caminho = new URL(url).pathname;
    pedidos.push(caminho);
    const rota = rotas[caminho];
    if (!rota) throw new Error(`Rota sem resposta no teste: ${caminho}`);
    const dados = await rota({ chave: headers.Authorization?.replace("Bearer ", ""), corpo: body });
    const status = dados?.status >= 400 ? dados.status : 200;
    return { ok: status < 400, status, json: async () => dados };
  };

  if (chave) window.localStorage.setItem("bibliotecaToken", chave);
  window.APP_CONFIG = { API_URL: "http://api.test" };
  window.eval(script);

  const $ = (seletor) => document.querySelector(seletor);
  const esperar = async (condicao) => {
    for (let i = 0; i < 200; i += 1) {
      if (condicao()) return;
      await new Promise((resolve) => { setTimeout(resolve, 5); });
    }
    throw new Error(`A tela não chegou ao estado esperado: ${condicao}`);
  };
  const entrar = (conta) => {
    $("#loginEmail").value = conta.email;
    $("#loginPassword").value = "senha-de-teste";
    $("#loginForm").dispatchEvent(new window.Event("submit", { cancelable: true, bubbles: true }));
  };
  const visivel = (seletor) => Boolean($(seletor)) && !$(seletor).closest(".hidden");

  return { window, document, $, rotas, pedidos, esperar, entrar, visivel };
}

// Segura uma resposta até o teste mandar soltar, como uma rede lenta.
export function segurar(resposta) {
  let soltar;
  const espera = new Promise((resolve) => { soltar = resolve; });
  return { rota: async (pedido) => { await espera; return resposta(pedido); }, soltar };
}
