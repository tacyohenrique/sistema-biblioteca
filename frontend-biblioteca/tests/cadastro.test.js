import { expect, test, vi } from "vitest";
import { JSDOM } from "jsdom";
import fs from "node:fs";

test.each([
  ["bookForm", { bookTitle: "Livro", bookAuthor: "Autora", bookCategory: "Ficção", bookQty: "3" }, "/livros/cadastro", "Cadastrar livro"],
  ["studentForm", { studentName: "Leitor Teste", studentEmail: "teste@example.com", studentPassword: "senha123" }, "/usuarios", "Cadastrar aluno"],
])("clique duplo em %s envia uma vez e falha preserva os dados", async (formId, fields, endpoint, label) => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script = fs.readFileSync(new URL("../script.js", import.meta.url), "utf8");
  const { window } = new JSDOM(html, { url: "http://localhost", runScripts: "outside-only" });
  const { document } = window;
  try {
    let rejectRequest;
    window.fetch = vi.fn(() => new Promise((resolve, reject) => { rejectRequest = reject; }));
    window.eval(script);
    const form = document.getElementById(formId);
    const button = form.querySelector("button[type=submit]");
    for (const [field, value] of Object.entries(fields)) {
      document.getElementById(field).value = value;
    }
    form.requestSubmit();
    form.requestSubmit();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe("Cadastrando...");
    expect(window.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = window.fetch.mock.calls[0];
    expect(url.endsWith(endpoint)).toBe(true);
    expect(options.method).toBe("POST");
    if (formId === "bookForm") expect(JSON.parse(options.body).quantidade).toBe(3);
    rejectRequest(new TypeError("Rede indisponível"));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    for (const [field, value] of Object.entries(fields)) {
      expect(document.getElementById(field).value).toBe(value);
    }
    expect(button.textContent).toBe(label);
  } finally {
    window.close();
  }
});


test.each(["emprestar", "devolver"])("bloqueia o segundo clique ao %s", async operation => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script = fs.readFileSync(new URL("../script.js", import.meta.url), "utf8");
  const { window } = new JSDOM(html, { url: "http://localhost", runScripts: "outside-only" });
  const { document } = window;
  try {
    let rejectRequest;
    window.fetch = vi.fn(() => new Promise((resolve, reject) => { rejectRequest = reject; }));
    window.eval(script + `
      currentUser = { perfil: "BIBLIOTECARIO" };
      students = [{ id: 7, nome: "Leitor", email: "teste@example.com" }];
      books = [{ id: 4, title: "Livro", available: 1 }];
      loans = [{ id: 11, exemplar_id: 3, usuario_id: 7, status: "ATIVO" }];
      renderLoans();
      openBook(4);
    `);
    document.querySelector("#loanStudent").value = "7";
    const button = document.querySelector(operation === "emprestar" ? "#loanBtn" : ".return-loan");
    button.click();
    button.click();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe(operation === "emprestar" ? "Registrando..." : "Devolvendo...");
    expect(window.fetch).toHaveBeenCalledTimes(1);
    rejectRequest(new TypeError("Rede indisponível"));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
  } finally {
    window.close();
  }
});
