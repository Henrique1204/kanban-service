# PostgreSQL e transações

## Por que usar pg diretamente

O driver `pg` recebe SQL e parâmetros separados e administra conexões. A escolha mantém visíveis a consulta, a transação e os recursos do PostgreSQL. Os repositórios passam a cuidar do mapeamento das colunas e dos tipos retornados.

`src/core/config/database.ts` cria um `Pool` quando há `DATABASE_URL`. Sem a variável, o serviço de infraestrutura ainda pode subir. Quando a primeira rota dependente de persistência for registrada, decida na inicialização se ela pode existir sem pool.

A configuração fixa UTC por sessão. Há dois limites de cinco segundos, um para obter conexão e outro para executar cada instrução. A produção valida o certificado TLS. Se o provedor usar uma autoridade privada, instale a cadeia confiável em vez de desligar a verificação. `SELECT 1` verifica a conexão antes de abrir a porta. A falha inicial libera o pool.

## Escolha o executor da consulta

Para uma consulta isolada, `pool.query` obtém e devolve uma conexão automaticamente. Para um lote atômico, todas as gravações precisam do mesmo `PoolClient`. `pool.query` dentro do lote poderia escolher outra conexão e confirmar uma alteração fora da transação.

Exemplo de repositório independente de Express para uma tabela hipotética:

```ts
import type { PoolClient } from 'pg';

type Executor = Pick<PoolClient, 'query'>;

async function createBoard(db: Executor, name: string) {
  const result = await db.query<{ id: string }>(
    'INSERT INTO boards (name) VALUES ($1) RETURNING id',
    [name],
  );
  return result.rows[0];
}
```

Parâmetros representam valores. Para ordenação dinâmica, mapeie as opções aceitas para nomes de colunas conhecidos. Tipos genéricos descrevem o retorno esperado, sem validar a linha em execução.

## Quando uma operação depende de outra

```ts
const board = await withTransaction(pool, async (client) => {
  const created = await createBoard(client, name);
  await client.query(
    'INSERT INTO columns (board_id, name) VALUES ($1, $2)',
    [created.id, 'A fazer'],
  );
  return created;
});
```

`src/database/withTransaction.ts` adquire a conexão, inicia a transação e só entrega o resultado após o commit. Se a segunda gravação falhar, o rollback desfaz a primeira. Um commit convertido pelo servidor em rollback é tratado como falha. Se também falhar o rollback, `AggregateError` preserva as duas causas e a conexão é descartada.

Deixe os erros escaparem do callback. Evite chamadas externas longas dentro da transação para não manter conexões e bloqueios ocupados. Use `tests/transaction.test.mjs` para testar os caminhos de falha e `tests/database.test.mjs` para validar o driver real.
