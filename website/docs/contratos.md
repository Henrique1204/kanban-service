# Validação e contratos HTTP

## Uma entrada, três usos

O TypeScript perde os tipos em execução. O Zod verifica valores recebidos da rede antes de entregá-los ao domínio. Em `src/modules/boards/BoardSchema.ts`, `CreateBoardSchema` remove espaços das extremidades e aceita nomes entre 1 e 100 caracteres. `z.infer` deriva o tipo de saída. `z.toJSONSchema` descreve a entrada no OpenAPI.

```ts
const input = CreateBoardSchema.parse({ name: '  Planejamento  ' });
// input.name passa a ser 'Planejamento'
```

## Quadros

Use PostgreSQL com as migrations aplicadas e apenas dados de teste. Ainda não há autenticação. Operações válidas retornam 502 se o banco estiver ausente, a consulta falhar ou o [resultado violar o contrato](./banco.md).

- POST `/api/v1/boards` com `{"name":"Planejamento"}` retorna 201 e `data` com `id` e `name`.
- PATCH `/api/v1/boards/:id` recebe o mesmo formato e retorna 200 com o quadro renomeado.
- GET `/api/v1/boards` retorna 200 e `data` com todos os quadros ativos em ordem de criação e ID, apenas com `id` e `name`.
- GET `/api/v1/boards/:id` retorna 200 com o quadro e `columns`. Cada coluna contém `cards`. As duas listas incluem apenas registros ativos, em ordem crescente de `position` e depois de `id`. Listas vazias aparecem como `[]`.

UUID v4 malformado gera 400. Um quadro ausente ou excluído gera 404 com `BOARD_NOT_FOUND`. POST e PATCH rejeitam campos extras, JSON inválido e corpos acima de 16 KiB com 400. O Zod rejeita padrões comuns de injeção. As consultas parametrizadas mantêm o texto separado do SQL.

Para validar, configure `TEST_DATABASE_URL` com um PostgreSQL descartável e rode `node --import tsx --test tests/board-http.test.mjs`.

## Respostas e falhas previsíveis

`src/core/http/responses.ts` fornece os envelopes. Use `response.status(201).json(success(created))` para criação e `response.json(paginated(rows, { page, limit, total }))` para consultas. A primeira página é 1 e o total conta a consulta inteira. O helper monta o formato, enquanto a consulta e a validação definem os valores.

```ts
throw new AppError(404, 'Quadro não encontrado.', 'BOARD_NOT_FOUND');
```

Em `src/core/errors/AppError.ts` o status seleciona uma mensagem e um código padrão. Os argumentos opcionais especializam o erro. O cliente toma decisões por `error.code` e exibe `error.message`. Inclua somente mensagens públicas em `AppError`.

`src/core/middlewares/ErrorHandler.ts` deixa o Express continuar quando os cabeçalhos já saíram. Para Zod, devolve 400 e seleciona o caminho e a mensagem de cada problema. Uma exceção inesperada resulta em 500 genérico.

```json
{
  "error": {
    "message": "Dados inválidos.",
    "code": "VALIDATION_ERROR",
    "issues": [{ "path": ["name"], "message": "O nome do quadro é obrigatório." }]
  }
}
```

## OpenAPI e Swagger UI

`src/core/docs/OpenApi.ts` reúne os schemas e exemplos do OpenAPI 3.1. O Swagger UI interpreta o JSON para permitir chamadas locais. A definição das operações é manual. Criar uma rota Express não altera a especificação sozinho.

`src/core/docs/DocsRoutes.ts` carrega `swagger-ui-express` somente no modo local. Isso mantém a dependência fora da imagem de produção. A interface busca `/api/docs/openapi.json` na mesma origem, com validador externo e configuração por query desativados.

Para reutilizar, crie um schema de módulo, exporte-o com `z.toJSONSchema(schema, { io: 'input' })` e adicione a operação em `paths`. Referencie o contrato com `#/components/schemas/CreateBoard`. Descreva manualmente transformações como `trim()`, que o JSON Schema não executa. Compare o exemplo documentado com a resposta real em um teste.

Execute `node --import tsx --test tests/boards.test.mjs tests/docs.test.mjs tests/errors.test.mjs tests/responses.test.mjs`.
