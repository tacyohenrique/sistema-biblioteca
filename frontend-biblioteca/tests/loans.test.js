import { expect, test } from "vitest";
import { JSDOM } from "jsdom";
import fs from "node:fs";

test("ordena atrasos, formata datas e filtra empréstimos sem expor o ID do leitor", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script = fs.readFileSync(new URL("../script.js", import.meta.url), "utf8");
  const { window } = new JSDOM(html, { url: "http://localhost", runScripts: "outside-only" });
  const { document } = window;
  try {
    window.Date = class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [2027, 0, 29, 14]));
      }
    };
    window.eval(script + `
      currentUser = { perfil: "LEITOR" };
      loans = [
        { id: 1, usuario_id: 3, exemplar_id: 1, status: "ATIVO", data_emprestimo: "2027-01-15", data_prevista_devolucao: "2027-01-29" },
        { id: 2, usuario_id: 3, exemplar_id: 2, status: "DEVOLVIDO", data_emprestimo: "2026-12-20", data_prevista_devolucao: "2027-01-03" },
        { id: 3, usuario_id: 3, exemplar_id: 3, status: "ATIVO", data_emprestimo: "2026-12-25", data_prevista_devolucao: "2027-01-08" }
      ];
      renderLoans();
      window.showStaff = () => { currentUser = { perfil: "BIBLIOTECARIO" }; renderLoans(); };
    `);
    const rows = () => [...document.querySelectorAll(".loan-row")].map(row => row.textContent);
    expect(rows()[0]).toContain("Atrasado há 21 dias");
    expect(rows()[0]).toContain("25/12/2026");
    expect(rows()[0]).toContain("08/01/2027");
    expect(rows()[1]).toContain("Ativo");
    expect(rows()[2]).toContain("Devolvido");
    expect(rows().join("")).not.toContain("Usuário #");
    expect(document.querySelectorAll(".return-loan")).toHaveLength(0);
    const filter = document.querySelector("#loanFilter");
    for (const [value, count] of [["ATIVO", 2], ["ATRASADO", 1], ["DEVOLVIDO", 1], ["", 3]]) {
      filter.value = value;
      filter.dispatchEvent(new window.Event("change"));
      expect(rows()).toHaveLength(count);
    }
    window.showStaff();
    expect(document.querySelectorAll(".return-loan")).toHaveLength(2);
  } finally {
    window.close();
  }
});
