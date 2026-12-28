---
slug: /
title: Guia da API
---

# Kanban Service

Este guia acompanha o código da API. Comece por uma requisição local, siga os dados até o banco ou consulte o [registro de decisões](./decisoes.md) para entender por que uma ferramenta entrou no projeto.

## Execute a primeira requisição

Na raiz de `kanban-service`, com Node.js 24 e pnpm 12.16.1, execute:

```sh
pnpm install --frozen-lockfile
pnpm run dev:local
```

Esses comandos executam o Node diretamente na máquina. Para iniciar a API com PostgreSQL sem o frontend, use [`pnpm run setup:dev` e `pnpm run dev`](./docker.md) com Docker ativo.

Em outro terminal, consulte `GET http://localhost:3001/api/health`. Com a configuração local padrão, a resposta é HTTP 200.

```json
{ "data": { "status": "ok" } }
```

Essa resposta confirma que a API recebeu a requisição. A rota não consulta o banco. Abra [Swagger UI](http://localhost:3001/api/docs/) para executar a mesma operação pelo navegador. Se a porta estiver em uso pelo frontend, ajuste `PORT` para o Node no host ou `KANBAN_API_DEV_PORT` para o Compose da API e atualize o endereço.

:::info Estado do projeto
Após as migrations, o banco contém as tabelas do primeiro quadro e a paleta de cores. O modo local acima pode iniciar sem banco. As [rotas de quadros](./contratos.md) precisam do banco e ainda não têm autenticação. A lista de operações reais está no [OpenAPI local](http://localhost:3001/api/docs/openapi.json).
:::

## Escolha um percurso

- **Implementar um módulo** — acompanhe a [arquitetura](./arquitetura.md), o [contrato HTTP](./contratos.md), a [proteção das requisições](./seguranca.md) e os [logs](./logs.md).
- **Persistir dados** — configure o [pool PostgreSQL](./banco.md), escreva uma [migration](./migrations.md) e consulte as [convenções de entidades](./entidades.md).
- **Executar e revisar** — siga o [Compose](./docker.md), a [política de dependências](./dependencias.md), os [testes](./testes.md) e o [fluxo de revisão](./documentacao.md).

Os caminhos são relativos à API. O prefixo `../` indica o projeto pai, que contém o frontend e o Compose de desenvolvimento.
