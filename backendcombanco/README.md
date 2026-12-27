# API da biblioteca

FastAPI, SQLAlchemy e JWT. Para ligar o sistema completo, siga o [README da raiz](../README.md). Aqui fica só o que é da API.

## Regras

- 3 perfis: `ADMIN`, `BIBLIOTECARIO` e `LEITOR`.
- Até 3 empréstimos ativos por leitor, de exemplar disponível, por 14 dias.
- Quem está com livro atrasado não pega outro.
- Renovação: até 2 vezes, contando 14 dias a partir do dia da renovação. Não vale para empréstimo atrasado nem para livro com reserva na fila.
- Reserva só de livro sem exemplar disponível, atendida por ordem de chegada.
- Multa de R$ 1,00 por dia de atraso, criada na devolução como `PENDENTE`.
- Livro sem exemplar disponível informa a data prevista de volta (`previsao_devolucao`), nunca com quem ele está.

Prazo, limite de renovações e multa ficam em `app/config.py` e podem mudar por `LOAN_DAYS`, `MAX_RENEWALS` e `FINE_PER_DAY`.

## Rodar só a API

Com Python 3.12, nesta pasta:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --port 8000
```

No Windows, ative com `.\.venv\Scripts\Activate.ps1`. Antes de ligar, troque no `.env` a chave e a senha do administrador. A documentação das rotas abre em `http://localhost:8000/docs`.

Se a tela estiver em outro endereço, coloque a origem dela em `CORS_ORIGINS`. Dá para listar mais de uma, separadas por vírgula.

## Banco

As tabelas são criadas na primeira vez que a API liga. O padrão é SQLite, no arquivo `biblioteca.db`. Para PostgreSQL:

```env
DATABASE_URL=postgresql+psycopg://usuario:senha@host:5432/biblioteca
```

`database/schema.sql` guarda o esquema em SQL para consulta.

## Testes

```bash
python -m pytest
```

## Arquivos antigos

`docker/Dockerfile` e `app/start.sh` são da primeira versão com container. Só o Terraform antigo ainda usa. A imagem atual sai do `Dockerfile` da raiz.
