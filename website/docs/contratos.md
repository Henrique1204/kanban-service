# Validação e contratos HTTP

## Uma entrada, três usos

O TypeScript perde os tipos em execução. O Zod verifica valores recebidos da rede antes de entregá-los ao domínio. Em `src/modules/boards/BoardSchema.ts`, `CreateBoardSchema` remove espaços das extremidades e aceita nomes entre 1 e 100 caracteres. `z.infer` deriva o tipo de saída. `z.toJSONSchema` descreve a entrada no OpenAPI.

```ts
const input = CreateBoardSchema.parse({ name: '  Planejamento  ' });
// input.name passa a ser 'Planejamento'
```

Em uma futura rota POST, monte `express.json()` antes do controller e passe o retorno de `parse` ao serviço. O schema não transforma o objeto original. Defina também o limite de corpo e o tratamento de JSON malformado antes de expor essa rota. Hoje o erro genérico do parser não possui um ramo próprio no middleware.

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
