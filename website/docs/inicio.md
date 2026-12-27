---
slug: /
title: Guia da API
---

# Kanban Service

Este guia acompanha o código da API. Comece por uma requisição local, siga os dados até o banco ou consulte o [registro de decisões](./decisoes.md) para entender por que uma ferramenta entrou no projeto.

## Execute a primeira requisição

Na raiz de `kanban-service`, com Node.js 24 e npm compatível com a política de sete dias, execute:

```sh
npm run setup
npm run dev
```

O setup executa [`npm ci`](./decisoes.md#npm-ci), que substitui a pasta `node_modules` da API pelas dependências registradas no `package-lock.json`. Se o manifesto e o lockfile forem incompatíveis, o setup falha. Se você já fez a instalação e as dependências continuam iguais, basta `npm run dev` para iniciar o servidor.

Em outro terminal, consulte `GET http://localhost:3001/api/health`. Com a configuração local padrão, a resposta é HTTP 200.

```json
{ "data": { "status": "ok" } }
```

Essa resposta confirma que a API recebeu a requisição. A rota não consulta o banco. Abra [Swagger UI](http://localhost:3001/api/docs/) para executar a mesma operação pelo navegador. Se a porta estiver em uso pelo frontend, escolha outro valor para `PORT` e ajuste o endereço.

:::info Estado do projeto
O serviço possui infraestrutura HTTP e de persistência. Os quadros ainda não têm endpoints ou tabelas. Os exemplos de negócio deste guia são modelos de implementação. A lista de operações reais está no [OpenAPI local](http://localhost:3001/api/docs/openapi.json).
:::

## Escolha um percurso

- **Implementar um módulo** — acompanhe a [arquitetura](./arquitetura.md), o [contrato HTTP](./contratos.md), a [proteção das requisições](./seguranca.md) e os [logs](./logs.md).
- **Persistir dados** — configure o [pool PostgreSQL](./banco.md), escreva uma [migration](./migrations.md) e consulte as [convenções de entidades](./entidades.md).
- **Executar e revisar** — siga o [Compose](./docker.md), a [política de dependências](./dependencias.md), os [testes](./testes.md) e o [fluxo de revisão](./documentacao.md).

Os caminhos são relativos à API. O prefixo `../` indica o projeto pai, que contém o frontend e o Compose de desenvolvimento.
