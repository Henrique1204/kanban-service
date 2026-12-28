# PostgreSQL e transações

## Por que usar pg diretamente

O driver `pg` recebe SQL e parâmetros separados e administra conexões. A escolha mantém visíveis a consulta, a transação e os recursos do PostgreSQL. Os repositórios passam a cuidar do mapeamento das colunas e dos tipos retornados.

`src/core/config/database.ts` cria um `Pool` quando há `DATABASE_URL`. Sem a variável, o serviço de infraestrutura ainda pode subir. As rotas de quadros respondem 502 quando precisam do banco e não há pool.

A configuração fixa UTC por sessão. Há dois limites de cinco segundos, um para obter conexão e outro para executar cada instrução. A produção valida o certificado TLS. Se o provedor usar uma autoridade privada, instale a cadeia confiável em vez de desligar a verificação. `SELECT 1` verifica a conexão antes de abrir a porta. A falha inicial libera o pool.

## Escolha o executor da consulta

Para uma consulta isolada, `pool.query` obtém e devolve uma conexão automaticamente. Para um lote atômico, todas as gravações precisam do mesmo `PoolClient`. `pool.query` dentro do lote poderia escolher outra conexão e confirmar uma alteração fora da transação.

Exemplo de repositório independente de Express para criar um quadro:

```ts
import { AppError } from '@core/errors/AppError';
import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { z } from 'zod';
import type { PoolClient } from 'pg';

type Executor = Pick<PoolClient, 'query'>;

async function createBoard(db: Executor, name: string) {
  const result = await db.query<{ id: string }>(
    'INSERT INTO public.boards (name) VALUES ($1) RETURNING id',
    [name],
  );
  const parsed = z.tuple([z.object({ id: ResourceIdSchema })]).safeParse(result.rows);
  if (!parsed.success) throw new AppError(502);
  return parsed.data[0];
}
```

Parâmetros representam valores. Para ordenação dinâmica, mapeie as opções aceitas para nomes de colunas conhecidos. Tipos genéricos descrevem o retorno esperado, sem validar a linha em execução.

## Como interpretar o resultado

Em uma consulta simples bem-sucedida, [pg.Result](https://node-postgres.com/apis/result) contém um array `rows`. Se nenhuma linha corresponder, `rows[0]` vale `undefined`. Ler uma propriedade desse valor sem verificar a ausência causaria um erro.

Em `BoardRepository`, a listagem aceita zero ou mais linhas. A consulta por ID e o PATCH aceitam no máximo uma linha e o serviço responde 404 quando ela falta. O POST exige exatamente uma linha em `RETURNING`. Se a consulta falhar ou os dados não corresponderem ao schema de resposta, o repositório responde com um erro de persistência (502). A validação após uma escrita isolada não desfaz uma alteração já confirmada.

Use nomes de tabelas por extenso, como `columns.board_id = boards.id`. No detalhe do quadro, `json_build_object` monta cada objeto a partir de pares de chave e valor. A expressão `ARRAY(SELECT ...)` reúne as linhas na ordem da subconsulta. Uma coluna ativa sem cartões recebe `cards: []`. Sem colunas ativas, o quadro recebe `columns: []`. Objetos aninhados e campos opcionais são validados pelos mesmos schemas que descrevem a resposta no OpenAPI.

Com `TEST_DATABASE_URL` apontando para um PostgreSQL descartável, execute `node --import tsx --test tests/board-http.test.mjs tests/board-repository.test.mjs` para conferir consultas reais e retornos anormais simulados.

## Quando uma operação depende de outra

```ts
const board = await withTransaction(pool, async (client) => {
  const created = await createBoard(client, name);
  await client.query(
    'INSERT INTO public.columns (board_id, name, position) VALUES ($1, $2, 0)',
    [created.id, 'A fazer'],
  );
  return created;
});
```

`src/database/withTransaction.ts` adquire a conexão, inicia a transação e só entrega o resultado após o commit. Se a segunda gravação falhar, o rollback desfaz a primeira. Um commit convertido pelo servidor em rollback é tratado como falha. Se também falhar o rollback, `AggregateError` preserva as duas causas e a conexão é descartada.

Deixe os erros escaparem do callback. Evite chamadas externas longas dentro da transação para não manter conexões e bloqueios ocupados. Use `tests/transaction.test.mjs` para testar os caminhos de falha e `tests/database.test.mjs` para validar o driver real.
