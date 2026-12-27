const API_URL = (window.APP_CONFIG?.API_URL || "http://localhost:8000").replace(/\/$/, "");

let books = [];
let students = [];
let loans = [];
let currentUser = null;

// Cada parte da tela: "carregando", "pronto" ou "erro".
const partes = { livros: "carregando", alunos: "carregando", emprestimos: "carregando", numeros: "carregando" };
let numeros = {};

// Muda a cada saída. Resposta pedida por uma sessão anterior é descartada.
let sessao = 0;

class SessaoEncerrada extends Error {}
class SemServidor extends Error {}
const MENSAGEM_SEM_SERVIDOR = "Não foi possível falar com o servidor. Confira a conexão e tente de novo.";

// O que estava digitado quando a sessão venceu. Só volta para a mesma conta.
let rascunho = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const toast = (message, type = "info") => {
  const element = $("#toast");
  element.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
  element.textContent = message;
  element.dataset.type = type;
  element.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => element.classList.remove("show"), type === "error" ? 7000 : 4000);
};

function authHeaders(extra = {}) {
  const token = localStorage.getItem("bibliotecaToken");
  return token ? { Authorization: `Bearer ${token}`, ...extra } : extra;
}

const api = async (endpoint, options = {}) => {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof URLSearchParams)) headers["Content-Type"] = headers["Content-Type"] || "application/json";
  Object.assign(headers, authHeaders());

  const minhaSessao = sessao;
  try {
    const response = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (minhaSessao !== sessao) throw new SessaoEncerrada();
    if (response.status === 401 && endpoint !== "/auth/login") {
      encerrarSessao({ vencida: true });
      throw new SessaoEncerrada();
    }
    if ([502, 503, 504].includes(response.status)) throw new SemServidor(MENSAGEM_SEM_SERVIDOR);
    if (!response.ok) {
      const detail = data.detail || data.mensagem || "Não foi possível concluir a operação.";
      const message = Array.isArray(detail) ? detail.map((x) => x.msg).join("; ") : detail;
      throw new Error(message);
    }
    return data;
  } catch (error) {
    if (minhaSessao !== sessao) throw new SessaoEncerrada();
    if (error instanceof TypeError) throw new SemServidor(MENSAGEM_SEM_SERVIDOR);
    throw error;
  }
};

function avisarErro(error) {
  if (error instanceof SessaoEncerrada) return;
  toast(error.message, "error");
}

function initials(text = "") {
  return text.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

function escapeHtml(value = "") {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function normalizeBook(book) {
  return {
    id: book.id,
    title: book.titulo,
    author: book.autor,
    category: book.categoria_nome || `Categoria #${book.categoria_id}`,
    categoryId: book.categoria_id,
    qty: Number(book.quantidade || 0),
    available: Number(book.disponiveis || 0),
    isbn: book.isbn || "",
    publisher: book.editora || "",
    year: book.ano_publicacao || "",
    returnDate: book.previsao_devolucao || ""
  };
}

const dataBR = (iso) => iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR") : "-";
const plural = (total, um, varios) => `${total} ${total === 1 ? um : varios}`;
const disponiveis = (book) => plural(book.available, "disponível", "disponíveis");

function bookCard(book) {
  const available = book.available > 0;
  return `<article class="book-card">
    <div class="book-cover" aria-hidden="true">${escapeHtml(initials(book.title))}</div>
    <h3 title="${escapeHtml(book.title)}"><button type="button" class="abrir-livro" data-id="${book.id}" aria-haspopup="dialog"><span>${escapeHtml(book.title)}</span></button></h3>
    <p>${escapeHtml(book.author)} · ${escapeHtml(book.category)}</p>
    <span class="badge ${available ? "available" : "unavailable"}">${available ? disponiveis(book) : "Indisponível"}</span>
  </article>`;
}

const mensagem = (titulo, texto = "", acao = "") => `<div class="form-card empty-state"><strong>${titulo}</strong>${texto ? `<p>${texto}</p>` : ""}${acao}</div>`;

// O que mostrar no lugar dos livros quando não há livro para mostrar.
function semLivros() {
  if (partes.livros === "carregando") {
    const cartao = `<div class="book-card esqueleto" aria-hidden="true"><div class="book-cover"></div><span class="linha"></span><span class="linha curta"></span></div>`;
    return `<span class="so-leitor">Carregando livros…</span>${cartao.repeat(4)}`;
  }
  if (partes.livros === "erro") return mensagem("Não foi possível carregar os livros.", "Tente de novo no aviso do alto da página.");
  if (currentUser?.perfil === "LEITOR") return mensagem("A biblioteca ainda não tem livros cadastrados.", "Assim que a equipe cadastrar o acervo, ele aparece aqui.");
  return mensagem("Nenhum livro cadastrado ainda.", "Comece pelo primeiro título do acervo.", `<button class="primary-btn small" type="button" data-cadastrar>Cadastrar livro</button>`);
}

function renderBooks(list = books) {
  const vazio = books.length ? mensagem("Nenhum livro encontrado.", "Tente outro título, autor ou categoria.") : semLivros();
  $("#catalogGrid").innerHTML = list.length ? list.map(bookCard).join("") : vazio;
  $("#featuredBooks").innerHTML = books.length ? books.slice(0, 4).map(bookCard).join("") : semLivros();
  $$("[data-cadastrar]").forEach((button) => button.addEventListener("click", () => showPage("livros")));
  $$(".abrir-livro").forEach((button) => button.addEventListener("click", () => openBook(Number(button.dataset.id))));

  const categories = [...new Set(books.map((book) => book.category))].sort((a, b) => a.localeCompare(b));
  const selected = $("#categoryFilter").value;
  $("#categoryFilter").innerHTML = `<option value="">Todas as categorias</option>${categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("")}`;
  $("#categoryFilter").value = categories.includes(selected) ? selected : "";
}

function filterBooks() {
  const query = $("#searchInput").value.toLowerCase().trim();
  const category = $("#categoryFilter").value;
  return books.filter((book) => {
    const matchesQuery = !query || `${book.title} ${book.author} ${book.category}`.toLowerCase().includes(query);
    return matchesQuery && (!category || book.category === category);
  });
}

function aviso(parte, nome) {
  if (partes[parte] === "pronto") return "";
  return partes[parte] === "erro" ? `<p>Não foi possível carregar ${nome}.</p>` : `<p>Carregando ${nome}…</p>`;
}

function renderStudents() {
  if (aviso("alunos", "os alunos")) {
    $("#studentsList").innerHTML = aviso("alunos", "os alunos");
    return;
  }
  $("#studentsList").innerHTML = `<h2>Alunos cadastrados (${students.length})</h2>${students.length ? students.map((student) => `<div class="student-row"><div><strong>${escapeHtml(student.nome)}</strong><span>${escapeHtml(student.email)}</span></div><span class="badge available">${student.ativo ? "Ativo" : "Inativo"}</span></div>`).join("") : "<p>Nenhum aluno cadastrado.</p>"}`;
}

function renderLoanStudentOptions() {
  const select = $("#loanStudent");
  if (!select) return;
  select.innerHTML = `<option value="">Selecione o aluno</option>${students.map((student) => `<option value="${student.id}">${escapeHtml(student.nome)} — ${escapeHtml(student.email)}</option>`).join("")}`;
}

function renderLoans() {
  const container = $("#loansList");
  const activeLoans = loans.filter((loan) => loan.status === "ATIVO");
  $("#activeLoansCount").textContent = partes.emprestimos === "pronto" ? plural(activeLoans.length, "ativo", "ativos") : "—";
  if (aviso("emprestimos", "os empréstimos")) {
    container.innerHTML = aviso("emprestimos", "os empréstimos");
    return;
  }
  if (!loans.length) {
    container.innerHTML = `<div class="empty-state"><strong>Nenhum empréstimo registrado.</strong><p>Os novos empréstimos aparecerão aqui.</p></div>`;
    return;
  }
  container.innerHTML = loans.map((loan) => {
    const exemplar = loan.exemplar_id;
    const book = books.find((item) => item.id === loan._livroId);
    const student = students.find((item) => item.id === loan.usuario_id);
    const active = loan.status === "ATIVO";
    return `<div class="loan-row"><div><strong>${escapeHtml(book?.title || `Exemplar #${exemplar}`)}</strong><span>${escapeHtml(student?.nome || `Usuário #${loan.usuario_id}`)} · ${dataBR(loan.data_emprestimo)} · devolução ${dataBR(loan.data_prevista_devolucao)}</span></div><div style="display:flex;gap:8px;align-items:center"><span class="badge ${active ? "available" : "unavailable"}">${active ? "Ativo" : escapeHtml(loan.status)}</span>${active && currentUser?.perfil !== "LEITOR" ? `<button class="text-btn return-loan" type="button" data-id="${loan.id}" aria-label="Devolver ${escapeHtml(book?.title || `exemplar ${exemplar}`)}">Devolver</button>` : ""}</div></div>`;
  }).join("");
  $$(".return-loan").forEach((button) => button.addEventListener("click", () => returnLoan(Number(button.dataset.id))));
}

function renderStats() {
  const campos = { "#statBooks": numeros.livros, "#statAvailable": numeros.disponiveis, "#statStudents": numeros.alunos, "#statLoans": numeros.emprestimos };
  Object.entries(campos).forEach(([id, valor]) => {
    if (partes.numeros === "carregando") $(id).innerHTML = `<span class="linha numero" aria-hidden="true"></span><span class="so-leitor">Carregando</span>`;
    else $(id).textContent = valor ?? "—";
  });
}

async function updateStats() {
  if (currentUser?.perfil === "LEITOR") {
    numeros = {
      livros: books.length,
      disponiveis: books.reduce((total, book) => total + book.available, 0),
      emprestimos: loans.filter((loan) => loan.status === "ATIVO").length
    };
  } else {
    numeros = await api("/dashboard");
  }
  partes.numeros = "pronto";
  renderStats();
}

function renderTudo() {
  renderBooks(filterBooks());
  renderStudents();
  renderLoans();
  renderStats();
}

function marcarPartes(de, para) {
  Object.keys(partes).forEach((parte) => { if (de.includes(partes[parte])) partes[parte] = para; });
  renderTudo();
}

async function loadBooks() {
  const data = await api("/livros");
  books = data.map(normalizeBook);
  partes.livros = "pronto";
  renderBooks(filterBooks());
}

async function loadStudents() {
  const data = await api("/usuarios");
  students = data.filter((user) => user.perfil === "LEITOR");
  partes.alunos = "pronto";
  renderStudents();
  renderLoanStudentOptions();
}

async function loadLoans() {
  const acervo = books;
  const data = await api(currentUser?.perfil === "LEITOR" ? "/emprestimos/me" : "/emprestimos");
  const exemplars = await Promise.all(acervo.map((book) => api(`/livros/${book.id}/exemplares`).catch((error) => {
    if (error instanceof SessaoEncerrada) throw error;
    return [];
  })));
  const exemplarToBook = new Map();
  exemplars.forEach((items, index) => items.forEach((item) => exemplarToBook.set(item.id, acervo[index].id)));
  loans = data.map((loan) => ({ ...loan, _livroId: exemplarToBook.get(loan.exemplar_id) }));
  partes.emprestimos = "pronto";
  renderLoans();
}

async function refreshData() {
  await loadBooks();
  if (currentUser?.perfil === "LEITOR") {
    students = [];
    partes.alunos = "pronto";
    await loadLoans();
    await updateStats();
  } else {
    await Promise.all([loadStudents(), loadLoans(), updateStats()]);
  }
}

async function loadCurrentUser() {
  currentUser = await api("/auth/me");
  const reader = currentUser.perfil === "LEITOR";
  $$("[data-page='livros'], [data-page='alunos'], [data-page-jump='livros']").forEach((button) => button.classList.toggle("hidden", reader));
  showPage("dashboard");
  $$("[data-ajuda]").forEach((lista) => lista.classList.toggle("hidden", (lista.dataset.ajuda === "leitor") !== reader));
  $("#userEmail").textContent = currentUser.email;
  $("#userRole").textContent = currentUser.perfil === "BIBLIOTECARIO" ? "Bibliotecário" : currentUser.perfil === "ADMIN" ? "Administrador" : "Leitor";
}

function previsaoDeVolta(book) {
  if (!book.qty) return "Este título ainda não tem exemplares na biblioteca.";
  if (!book.returnDate) return "Todos os exemplares estão fora. Ainda não há data prevista de volta.";
  if (new Date(`${book.returnDate}T23:59:59`) < new Date()) return "A devolução deste livro está atrasada, então não há data certa de volta.";
  return `Previsão de volta: ${dataBR(book.returnDate)}.`;
}

function openBook(id) {
  const book = books.find((item) => item.id === id);
  if (!book) return;
  const available = book.available > 0;
  $("#modalContent").innerHTML = `<div class="modal-cover" aria-hidden="true">${escapeHtml(initials(book.title))}</div><span class="badge ${available ? "available" : "unavailable"}">${available ? disponiveis(book) : "Indisponível"}</span><h2 id="modalTitulo">${escapeHtml(book.title)}</h2><p><strong>Autor:</strong> ${escapeHtml(book.author)}<br><strong>Categoria:</strong> ${escapeHtml(book.category)}<br><strong>Acervo:</strong> ${plural(book.qty, "exemplar", "exemplares")}${book.year ? `<br><strong>Ano:</strong> ${book.year}` : ""}${book.publisher ? `<br><strong>Editora:</strong> ${escapeHtml(book.publisher)}` : ""}${book.isbn ? `<br><strong>ISBN:</strong> ${escapeHtml(book.isbn)}` : ""}</p>${available && currentUser?.perfil !== "LEITOR" ? `<div class="loan-form"><label>Aluno<select id="loanStudent" class="modal-select"></select></label><p id="loanErro" class="erro" role="alert"></p><button class="primary-btn" id="loanBtn" type="button">Registrar empréstimo</button></div>` : `<p class="orientacao">${available ? "Para levar este livro, peça no balcão da biblioteca. A equipe registra o empréstimo na sua conta." : previsaoDeVolta(book)}</p>`}`;
  livroAberto = id;
  if (!$("#bookModal").open) $("#bookModal").showModal();
  if (available && currentUser?.perfil !== "LEITOR") {
    renderLoanStudentOptions();
    $("#loanBtn").onclick = () => registerLoan(book.id);
  }
}

let livroAberto = null;

function fecharLivro() {
  if ($("#bookModal").open) $("#bookModal").close();
}

// A lista pode ter sido redesenhada com a janela aberta: o foco volta para o livro pelo código.
function devolverFoco() {
  const livro = [...$$(`.abrir-livro[data-id="${livroAberto}"]`)].find((button) => !button.closest(".hidden"));
  livroAberto = null;
  livro?.focus();
}

async function registerLoan(bookId) {
  const studentId = Number($("#loanStudent").value);
  $("#loanErro").textContent = "";
  if (!studentId) {
    $("#loanErro").textContent = "Selecione um aluno.";
    $("#loanStudent").focus();
    return;
  }
  $("#loanBtn").disabled = true;
  try {
    const exemplars = await api(`/livros/${bookId}/exemplares`);
    const exemplar = exemplars.find((item) => item.status === "DISPONIVEL");
    if (!exemplar) throw new Error("Nenhum exemplar disponível.");
    await api("/emprestimos", { method: "POST", body: JSON.stringify({ exemplar_id: exemplar.id, usuario_id: studentId }) });
    fecharLivro();
    toast("Empréstimo registrado com sucesso!", "success");
    await carregarDados();
    if (document.activeElement === document.body) { livroAberto = bookId; devolverFoco(); }
  } catch (error) {
    if (error instanceof SessaoEncerrada) return;
    $("#loanErro").textContent = error.message;
    $("#loanBtn").disabled = false;
  }
}

async function returnLoan(id) {
  try {
    await api(`/emprestimos/${id}/devolver`, { method: "POST" });
    toast("Livro devolvido com sucesso!", "success");
    await carregarDados();
  } catch (error) { avisarErro(error); }
}

function showPage(page) {
  if (currentUser?.perfil === "LEITOR" && ["livros", "alunos"].includes(page)) {
    toast("Esta operação é reservada à equipe da biblioteca.", "error");
    return;
  }
  $$(".page").forEach((section) => section.classList.add("hidden"));
  $(`#page-${page}`).classList.remove("hidden");
  $$(".nav-item[data-page]").forEach((item) => {
    item.classList.toggle("active", item.dataset.page === page);
    if (item.dataset.page === page) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  const titles = { dashboard: "Visão geral", catalogo: "Catálogo de livros", livros: "Cadastrar livro", alunos: "Alunos", emprestimos: "Empréstimos", ajuda: "Ajuda" };
  $("#pageTitle").textContent = titles[page] || "Biblioteca";
  if (page === "catalogo") renderBooks(filterBooks());
  if (page === "alunos") renderStudents();
  if (page === "emprestimos") renderLoans();
}

function limparDados() {
  books = [];
  students = [];
  loans = [];
  currentUser = null;
  $$("#app form").forEach((form) => form.reset());
  $("#searchInput").value = "";
  $("#categoryFilter").value = "";
  fecharLivro();
  $("#modalContent").innerHTML = "";
  numeros = {};
  $("#userEmail").textContent = "";
  $("#userRole").textContent = "";
  $("#toast").classList.remove("show");
  marcarPartes(["pronto", "erro"], "carregando");
}

function mostrarTela(id) {
  ["#loginScreen", "#semServidor", "#app"].forEach((tela) => $(tela).classList.toggle("hidden", tela !== id));
}

const camposDigitados = () => [...$$("#app form input")].filter((campo) => campo.value !== campo.defaultValue);

function guardarRascunho() {
  // Senha nunca fica guardada: a pessoa digita de novo.
  const campos = camposDigitados().filter((campo) => campo.type !== "password");
  if (!currentUser || !campos.length) return null;
  return { usuarioId: currentUser.id, pagina: campos[0].closest(".page").id.replace("page-", ""), campos: campos.map((campo) => [campo.id, campo.value]) };
}

function recuperarRascunho() {
  const guardado = rascunho;
  rascunho = null;
  if (guardado?.usuarioId !== currentUser.id) return false;
  guardado.campos.forEach(([id, valor]) => { $(`#${id}`).value = valor; });
  showPage(guardado.pagina);
  return true;
}

function encerrarSessao({ vencida = false } = {}) {
  rascunho = vencida ? guardarRascunho() : null;
  sessao += 1;
  localStorage.removeItem("bibliotecaToken");
  limparDados();
  mostrarTela("#loginScreen");
  $("#loginForm").reset();
  $("#loginEmail").focus();
  $("#avisoLogin").classList.toggle("hidden", !vencida);
  $("#avisoLogin").textContent = vencida
    ? `Sua sessão terminou. Entre de novo para continuar.${rascunho ? " O que você estava digitando volta quando entrar com a mesma conta." : ""}`
    : "";
}

function sair() {
  if (camposDigitados().length && !window.confirm("Há um formulário preenchido que ainda não foi salvo. Sair mesmo assim?")) return;
  encerrarSessao();
}

// Abre o sistema com a chave guardada. Servidor fora do ar não desconecta ninguém.
async function abrirApp() {
  try {
    await loadCurrentUser();
  } catch (error) {
    if (!(error instanceof SessaoEncerrada)) mostrarTela("#semServidor");
    return;
  }
  mostrarTela("#app");
  $("#pageTitle").focus();
  $("#avisoLogin").classList.add("hidden");
  if (recuperarRascunho()) toast("Seu formulário voltou. Se havia uma senha nele, digite de novo.", "info");
  await carregarDados();
}

async function carregarDados() {
  const aviso = $("#avisoServidor");
  marcarPartes(["erro"], "carregando");
  try {
    await refreshData();
    aviso.classList.add("hidden");
  } catch (error) {
    if (error instanceof SessaoEncerrada) return;
    marcarPartes(["carregando"], "erro");
    $("#avisoServidorTexto").textContent = error.message;
    aviso.classList.remove("hidden");
  }
}

async function tentarDeNovo(event, acao) {
  const botao = event.currentTarget;
  botao.disabled = true;
  await acao();
  botao.disabled = false;
}

async function handleLogin(event) {
  event.preventDefault();
  const email = $("#loginEmail").value.trim();
  const senha = $("#loginPassword").value;
  const submit = $("#loginForm button[type='submit']");
  submit.disabled = true;
  submit.textContent = "Entrando...";
  try {
    const form = new URLSearchParams();
    form.set("username", email);
    form.set("password", senha);
    const result = await api("/auth/login", { method: "POST", body: form, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    localStorage.setItem("bibliotecaToken", result.access_token);
    await abrirApp();
  } catch (error) { avisarErro(error); }
  finally { submit.disabled = false; submit.textContent = "Entrar"; }
}

$("#loginForm").addEventListener("submit", handleLogin);
$("#togglePassword").onclick = () => { const password = $("#loginPassword"); password.type = password.type === "password" ? "text" : "password"; const oculta = password.type === "password"; $("#togglePassword").textContent = oculta ? "Mostrar" : "Ocultar"; $("#togglePassword").setAttribute("aria-label", oculta ? "Mostrar senha" : "Ocultar senha"); };
$("#logoutBtn").onclick = sair;
$("#semServidorSair").onclick = () => encerrarSessao();
$("#semServidorTentar").onclick = (event) => tentarDeNovo(event, abrirApp);
$("#avisoServidorTentar").onclick = (event) => tentarDeNovo(event, carregarDados);
window.addEventListener("beforeunload", (event) => { if (camposDigitados().length) event.preventDefault(); });
// Outra aba trocou de conta ou saiu: esta não pode continuar com os dados antigos na tela.
window.addEventListener("storage", (event) => { if (event.key === "bibliotecaToken" || event.key === null) window.location.reload(); });
$$("[data-page]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));
$$("[data-page-jump]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.pageJump)));
$("#searchInput").addEventListener("input", () => renderBooks(filterBooks()));
$("#categoryFilter").addEventListener("change", () => renderBooks(filterBooks()));

$("#bookForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const quantity = Number($("#bookQty").value);
  const categoryName = $("#bookCategory").value.trim();
  if (!$("#bookTitle").value.trim() || !$("#bookAuthor").value.trim() || !categoryName || quantity < 1) return toast("Preencha corretamente os campos obrigatórios.", "error");
  try {
    let category = (await api("/categorias")).find((item) => item.nome.toLowerCase() === categoryName.toLowerCase());
    if (!category) category = await api("/categorias", { method: "POST", body: JSON.stringify({ nome: categoryName }) });
    const book = await api("/livros", { method: "POST", body: JSON.stringify({ titulo: $("#bookTitle").value.trim(), autor: $("#bookAuthor").value.trim(), categoria_id: category.id }) });
    for (let i = 1; i <= quantity; i++) await api(`/livros/${book.id}/exemplares`, { method: "POST", body: JSON.stringify({ tombo: `L${book.id}-${String(i).padStart(3, "0")}` }) });
    event.target.reset(); $("#bookQty").value = 1; toast("Livro e exemplares cadastrados com sucesso!", "success"); await carregarDados(); showPage("catalogo");
  } catch (error) { avisarErro(error); }
});

$("#studentForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = { nome: $("#studentName").value.trim(), email: $("#studentEmail").value.trim(), senha: $("#studentPassword").value, perfil: "LEITOR" };
  if (payload.senha.length < 6) return toast("A senha do aluno deve ter pelo menos 6 caracteres.", "error");
  try { await api("/usuarios", { method: "POST", body: JSON.stringify(payload) }); event.target.reset(); toast("Aluno cadastrado com sucesso!", "success"); await carregarDados(); }
  catch (error) { avisarErro(error); }
});

$("#closeModal").onclick = fecharLivro;
$("#bookModal").addEventListener("close", devolverFoco);
$("#bookModal").addEventListener("click", (event) => { if (event.target.id === "bookModal") fecharLivro(); });

if (localStorage.getItem("bibliotecaToken")) abrirApp();
