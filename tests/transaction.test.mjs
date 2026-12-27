import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withTransaction } from '../src/database/withTransaction.ts';

function simulate(failures = {}, commit = 'COMMIT') {
  const calls = [];
  const client = {
    async query(sql) {
      calls.push(sql);
      if (failures[sql]) throw failures[sql];
      return { command: sql === 'COMMIT' ? commit : sql };
    },
    release(discard) {
      calls.push(discard ? 'discard' : 'release');
    },
  };
  const pool = {
    async connect() {
      calls.push('connect');
      if (failures.connect) throw failures.connect;
      return client;
    },
  };
  return { pool, client, calls };
}

test('Confirma o trabalho na mesma conexão e retorna o resultado', async () => {
  const { pool, client, calls } = simulate();
  const result = await withTransaction(pool, async (connection) => {
    assert.equal(connection, client);
    await connection.query('INSERT');
    return 42;
  });
  assert.equal(result, 42);
  assert.deepEqual(calls, ['connect', 'BEGIN', 'INSERT', 'COMMIT', 'release']);
});

for (const [stage, expected] of [
  ['connect', ['connect']],
  ['BEGIN', ['connect', 'BEGIN', 'discard']],
  ['INSERT', ['connect', 'BEGIN', 'INSERT', 'ROLLBACK', 'release']],
  ['COMMIT', ['connect', 'BEGIN', 'INSERT', 'COMMIT', 'ROLLBACK', 'release']],
]) {
  test(`Preserva o erro de ${stage} e libera a conexão quando obtida`, async () => {
    const failure = new Error(stage);
    const { pool, calls } = simulate({ [stage]: failure });
    await assert.rejects(
      withTransaction(pool, (client) => client.query('INSERT')),
      (error) => error === failure,
    );
    assert.deepEqual(calls, expected);
  });
}

test('Descarta a conexão e preserva ambas as falhas se o rollback falhar', async () => {
  const original = new Error('operação');
  const rollback = new Error('rollback');
  const { pool, calls } = simulate({ INSERT: original, ROLLBACK: rollback });
  await assert.rejects(
    withTransaction(pool, (client) => client.query('INSERT')),
    (error) => {
      assert.equal(error.cause, original);
      assert.deepEqual(error.errors, [original, rollback]);
      return true;
    },
  );
  assert.deepEqual(calls, [
    'connect',
    'BEGIN',
    'INSERT',
    'ROLLBACK',
    'discard',
  ]);
});

test('Rejeita um COMMIT que o PostgreSQL converteu em rollback', async () => {
  const { pool } = simulate({}, 'ROLLBACK');
  await assert.rejects(
    withTransaction(pool, async () => 42),
    /abortou/,
  );
});
