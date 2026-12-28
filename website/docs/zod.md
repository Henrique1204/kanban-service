---
sidebar_label: Zod
slug: /decisoes/zod
---

# Zod e a validação de dados

Um campo TypeScript declarado como `name: string` não impede um cliente HTTP de enviar `{"name":42}`. Também não impede uma pessoa de enviar só espaços. O [Zod](https://zod.dev/basics) permite definir essas regras uma vez e executá-las quando os dados entram no serviço.

## Por que precisamos dele?

Um **schema** descreve quais valores aceitamos e como prepará-los para uso. A partir dele, obtemos dados validados, um tipo para o compilador e parte do documento OpenAPI. Manter três definições independentes poderia fazer o formulário aceitar 120 caracteres enquanto a API permite 100.

Poderíamos escrever condicionais para cada campo. O ganho do Zod aparece ao combinar regras, localizar erros em objetos e reutilizar a definição. Quando o contrato oficial de um projeto já vem pronto em JSON Schema, vale avaliar um validador que consuma esse contrato diretamente.

## Monte uma regra de entrada

Em `src/modules/boards/BoardSchema.ts`, o campo `name` passa pelas operações abaixo. O exemplo abrevia as mensagens personalizadas do arquivo.

```ts
import { z } from 'zod';

const CreateBoardSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
});
type CreateBoardInput = z.infer<typeof CreateBoardSchema>;
```

- `z.object` descreve a estrutura. `z.string` rejeita números e valores ausentes sem convertê-los em texto.
- `trim` remove espaços nas pontas antes de medir. `min(1)` rejeita o texto que ficou vazio. `max(100)` limita o nome já tratado.
- `z.infer` extrai o tipo de saída. Ele ajuda quem escreve o serviço, mas o tipo `string` sozinho não representa o limite de tamanho.

Por padrão, [`z.object`](https://zod.dev/api#objects) descarta chaves desconhecidas na saída. Use o objeto retornado pela validação. Repassar o corpo original recuperaria valores que o schema descartou.

## Experimente o schema real

Execute o exemplo em PowerShell na raiz da API. Ele funciona sem banco e sem iniciar o Express.

```powershell
@'
import { CreateBoardSchema as schema } from './src/modules/boards/BoardSchema.ts';
for (const name of ['  Planejamento  ', '   ', 42, 'a'.repeat(101)]) {
  const result = schema.safeParse({ name });
  console.log(result.success ? result.data : result.error.issues[0].message);
}
'@ | node --import tsx --input-type=module
```

A primeira saída contém `Planejamento` sem espaços nas pontas. As demais explicam, respectivamente, nome vazio, tipo incorreto e limite excedido. O exemplo usa dados fictícios. Evite imprimir entradas reais de configuração.

## Quando usar parse ou safeParse?

**Na inicialização**, `src/core/config/env.ts` usa `safeParse`. O resultado tem uma propriedade `success` que permite escolher o próximo passo sem capturar uma exceção. Se a configuração falhar, é possível informar quais chaves precisam de correção sem expor seus conteúdos.

**No POST e no PATCH de quadros**, `const input = CreateBoardSchema.parse(request.body)` devolve os dados tratados ou lança `ZodError`. O middleware em `src/core/middlewares/ErrorHandler.ts` converte esse erro em HTTP 400 com `VALIDATION_ERROR` e uma lista de campos e mensagens. O leitor JSON limita o corpo a 16 KiB. O schema também rejeita o caractere nulo e padrões comuns de injeção. A proteção no banco vem dos parâmetros SQL.

**No contrato**, `z.toJSONSchema(CreateBoardSchema, { io: 'input' })` descreve o que o cliente pode enviar. A [conversão para JSON Schema](https://zod.dev/json-schema) não executa `trim`. Documente a transformação com exemplos no [Swagger](./swagger.md).

## Como levar para outro módulo

Comece pelo formato de entrada, defina quais campos são obrigatórios e teste valores imediatamente antes e depois de cada limite. Passe a saída validada ao serviço. Uma entrada bem formada ainda pode referenciar um quadro inexistente ou de outra pessoa. Essas verificações dependem do banco e da autorização.

Rode `node --import tsx --test tests/boards.test.mjs tests/env.test.mjs tests/errors.test.mjs` para conferir as regras e o [formato dos erros](./contratos.md).
