"""Regras de empréstimo que dependem da data, em um banco só de teste."""
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import get_db
from app.main import app
from app.models import (
    Base, Categoria, Emprestimo, Exemplar, Livro, Perfil, Reserva,
    StatusEmprestimo, StatusExemplar, Usuario,
)
from app.security import create_access_token

HOJE = date.today()


@pytest.fixture
def db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    sessao = sessionmaker(bind=engine, expire_on_commit=False)()
    app.dependency_overrides[get_db] = lambda: sessao
    yield sessao
    app.dependency_overrides.pop(get_db)
    sessao.close()
    engine.dispose()


@pytest.fixture
def leitor(db):
    pessoa = Usuario(
        nome="Leitor de teste", email="leitor-renovacao@example.com",
        senha_hash="nao-usada", perfil=Perfil.LEITOR, ativo=True,
    )
    db.add(pessoa)
    db.commit()
    return pessoa


@pytest.fixture
def cliente(leitor):
    # Sem o "with", a inicialização da API não roda e o banco real nem é aberto.
    return TestClient(app, headers={"Authorization": f"Bearer {create_access_token(str(leitor.id))}"})


def emprestar(db, leitor, previsto, tombo="R-001", livro=None):
    if livro is None:
        livro = Livro(titulo="Livro de teste", autor="Autora", categoria=Categoria(nome="Teste"))
    exemplar = Exemplar(livro=livro, tombo=tombo, status=StatusExemplar.EMPRESTADO)
    emprestimo = Emprestimo(
        usuario=leitor, exemplar=exemplar, data_emprestimo=HOJE - timedelta(days=7),
        data_prevista_devolucao=previsto, status=StatusEmprestimo.ATIVO, renovacoes=0,
    )
    db.add(emprestimo)
    db.commit()
    return emprestimo


def test_renovar_conta_a_partir_de_hoje(db, leitor, cliente):
    emprestimo = emprestar(db, leitor, HOJE + timedelta(days=7))
    resposta = cliente.post(f"/emprestimos/{emprestimo.id}/renovar")
    assert resposta.status_code == 200
    assert resposta.json()["data_prevista_devolucao"] == str(HOJE + timedelta(days=settings.loan_days))
    assert resposta.json()["renovacoes"] == 1


def test_renovacao_para_no_limite(db, leitor, cliente):
    emprestimo = emprestar(db, leitor, HOJE + timedelta(days=7))
    respostas = [cliente.post(f"/emprestimos/{emprestimo.id}/renovar") for _ in range(5)]
    assert [r.status_code for r in respostas] == [200] * settings.max_renewals + [409] * (5 - settings.max_renewals)
    assert "limite de renovações" in respostas[-1].json()["detail"]
    db.refresh(emprestimo)
    assert emprestimo.data_prevista_devolucao == HOJE + timedelta(days=settings.loan_days)


def test_atrasado_nao_renova_e_a_multa_continua(db, leitor, cliente):
    vencimento = HOJE - timedelta(days=3)
    emprestimo = emprestar(db, leitor, vencimento)
    resposta = cliente.post(f"/emprestimos/{emprestimo.id}/renovar")
    assert resposta.status_code == 409
    assert "atrasado" in resposta.json()["detail"]
    db.refresh(emprestimo)
    assert (emprestimo.data_prevista_devolucao, emprestimo.renovacoes) == (vencimento, 0)

    assert cliente.post(f"/emprestimos/{emprestimo.id}/devolver").status_code == 200
    multas = cliente.get("/multas/me").json()
    assert [m["valor"] for m in multas] == [3 * settings.fine_per_day]


def test_vencendo_hoje_ainda_renova(db, leitor, cliente):
    emprestimo = emprestar(db, leitor, HOJE)
    assert cliente.post(f"/emprestimos/{emprestimo.id}/renovar").status_code == 200


def test_livro_com_reserva_na_fila_nao_renova(db, leitor, cliente):
    emprestimo = emprestar(db, leitor, HOJE + timedelta(days=7))
    outra = Usuario(nome="Outra pessoa", email="fila@example.com", senha_hash="nao-usada", perfil=Perfil.LEITOR, ativo=True)
    db.add(Reserva(usuario=outra, livro=emprestimo.exemplar.livro))
    db.commit()
    resposta = cliente.post(f"/emprestimos/{emprestimo.id}/renovar")
    assert resposta.status_code == 409
    assert "reserva" in resposta.json()["detail"]


def test_livro_indisponivel_informa_a_data_e_nao_a_pessoa(db, leitor, cliente):
    primeiro = emprestar(db, leitor, HOJE + timedelta(days=9))
    livro = primeiro.exemplar.livro
    emprestar(db, leitor, HOJE + timedelta(days=4), tombo="R-002", livro=livro)
    dados = cliente.get("/livros").json()[0]
    assert dados["previsao_devolucao"] == str(HOJE + timedelta(days=4))
    assert leitor.nome not in str(dados) and leitor.email not in str(dados)

    db.add(Exemplar(livro=livro, tombo="R-003", status=StatusExemplar.DISPONIVEL))
    db.commit()
    assert cliente.get("/livros").json()[0]["previsao_devolucao"] is None
