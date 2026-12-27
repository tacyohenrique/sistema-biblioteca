# Tela da biblioteca

HTML, CSS e JavaScript, sem etapa de build. Para ligar o sistema, siga o [README da raiz](../README.md).

| Arquivo | O que faz |
| --- | --- |
| `index.html` | Páginas, menu e janela do livro |
| `style.css` | Visual, do celular ao computador |
| `script.js` | Entrada, catálogo, cadastros e empréstimos |
| `config.js` | Endereço da API. O padrão é `/api`, que o Nginx repassa para o FastAPI |
| `tests/` | Testes com Vitest e jsdom |

## Testes

Com Node.js 24:

```bash
npm ci
npm test
```

Os testes abrem o `index.html` de verdade e usam uma API de mentira (`tests/tela.js`). Não precisam de Docker nem de banco.

## Arquivos antigos

`Dockerfile`, `docker-compose.yml` e `nginx/default.conf` são de quando a tela tinha um container só dela. Só o Terraform antigo ainda usa. A imagem atual sai do `Dockerfile` da raiz.
