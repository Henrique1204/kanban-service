---
sidebar_label: Swagger e OpenAPI
slug: /decisoes/swagger
---

# Swagger UI e OpenAPI 3.1

O frontend precisa saber se o status vem em `status` ou em `data.status`. Ler o código de cada controller para descobrir isso cria dependência da implementação. Um contrato HTTP publica o formato esperado e uma interface de teste permite comparar a promessa com a resposta real.

## Quem faz o quê?

- [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0.html) é a especificação que define como representar operações, parâmetros, respostas e erros. No Kanban, `src/core/docs/OpenApi.ts` monta um objeto que a API entrega em JSON.
- [Swagger UI](https://swagger.io/tools/swagger-ui/) lê esse documento, apresenta os campos e permite executar chamadas HTTP pelo navegador.
- [swagger-ui-express](https://github.com/scottie1984/swagger-ui-express) entrega a página e os arquivos JavaScript e CSS pelo próprio Express. Isso evita manter um segundo servidor para experimentar a API.
- O [Zod](./zod.md) fornece schemas de dados. O Docusaurus guarda o raciocínio e os tutoriais que uma descrição de campos não consegue transmitir.

Um contrato legível por ferramentas também pode alimentar geradores de clientes e testes de compatibilidade. Hoje usamos a visualização e testes locais. A geração de clientes não faz parte do build.

## Faça sua primeira chamada

1. Na pasta do serviço, execute `pnpm run dev`. Abra o [Swagger local](http://localhost:3001/api/docs/) e expanda **GET /api/health**.
2. Leia **Responses** antes de executar. Esse trecho vem do documento e mostra o que esperamos receber.
3. Clique em **Try it out** e **Execute**. Em **Server response**, confira o status 200 e o corpo abaixo. Essa chamada é real. Em futuras operações de escrita, use apenas dados de teste.
4. Abra o [JSON do OpenAPI](http://localhost:3001/api/docs/openapi.json) e procure `getHealth`. Compare o exemplo registrado com a resposta do servidor.

```json
{ "data": { "status": "ok" } }
```

O sucesso confirma que o servidor HTTP respondeu. Essa operação não consulta o PostgreSQL. Se a interface retornar 404, confira se iniciou a API em desenvolvimento local e se a porta é a correta. Em produção as rotas de documentação ficam ausentes.

## Como ler e escrever uma operação

Em `createOpenApi()`, `openapi: '3.1.0'` identifica a versão da especificação. `info.version` identifica a versão declarada do serviço. O prefixo `/api/v1` das futuras rotas de negócio trata outra questão, a compatibilidade dos consumidores.

Para consultar a operação sem a interface, use PowerShell com o servidor aberto.

```powershell
$spec = Invoke-RestMethod http://localhost:3001/api/docs/openapi.json
$spec.paths.'/api/health'.get.responses.'200'.content.'application/json'
$spec.components.schemas.Health
```

A primeira consulta mostra o exemplo e uma referência. A segunda abre a definição reutilizada. O caminho `#/components/schemas/Health` começa na raiz do próprio documento. A referência [`$ref`](https://spec.openapis.org/oas/v3.1.0.html#reference-object) evita copiar a mesma definição para várias operações.

### Roteiro para a próxima rota

1. Implemente e teste a rota real. Registre caminho e método em `paths` e dê um `operationId` único à operação.
2. Para uma entrada JSON, declare `requestBody.content` com a chave `application/json`. No campo `schema`, referencie a definição de entrada. Por exemplo, `{ $ref: '#/components/schemas/CreateBoard' }` aponta para o schema que já existe. A criação de quadros ainda não está disponível por HTTP.
3. Declare cada resultado em `responses`. Inclua descrição, formato e exemplo de sucesso. Reutilize `#/components/responses/InvalidInput` para erros de validação e `TooManyRequests` se passar pelo limitador. Um componente disponível só aparece na operação quando ela o referencia.
4. Compare a resposta real com o contrato em um teste. Execute `node --import tsx --test tests/docs.test.mjs tests/health.test.mjs`. Uma rota nova no Express não atualiza `paths` automaticamente.

## Por que restringimos a interface?

Em `src/App.ts`, o modo local e o ambiente de desenvolvimento precisam estar ativos ao mesmo tempo. `src/core/docs/DocsRoutes.ts` carrega a dependência sob demanda. Assim a imagem de produção pode omitir a biblioteca.

Nas [opções do Swagger UI](https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/), `validatorUrl: null` evita enviar o contrato a um validador externo e `queryConfigEnabled: false` impede que a URL da página altere a configuração por parâmetros. O [Helmet](./helmet.md) limita conexões à mesma origem. A interface passa pelo [limitador](./rate-limit.md). Se receber 429, aguarde o prazo da resposta antes de recarregar.
