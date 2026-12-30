import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ColumnService } from '@modules/columns/ColumnService';
import { Pool } from 'pg';
import { App } from '../src/App.ts';

test('INSERT sem retorno vira 502 e rollback', async () => {
  const commands = [];
  const service = new ColumnService({
    connect: async () => ({
      async query(sql) {
        commands.push(sql);
        return {
          rows: sql.startsWith('SELECT')
            ? [{ id: 'd25900b3-c595-47ab-a40d-c9f1d81a8497' }]
            : [],
        };
      },
      release() {},
    }),
  });
  await assert.rejects(
    service.create({
      boardId: 'd25900b3-c595-47ab-a40d-c9f1d81a8497',
      title: 'A',
    }),
    { code: 'BAD_GATEWAY', statusCode: 502 },
  );
  assert.equal(commands.at(-1), 'ROLLBACK');
});

test('Colunas por HTTP com escritas concorrentes', {
  skip: !process.env.TEST_COLUMN_DATABASE_URL,
}, async (t) => {
  const pool = new Pool({
    connectionString: process.env.TEST_COLUMN_DATABASE_URL,
  });
  t.after(() => pool.end());
  for (const migration of [
    '002_audit_timestamps',
    '003_boards_columns_cards',
  ]) {
    await pool.query(
      await readFile(`database/migrations/${migration}.sql`, 'utf8'),
    );
  }
  const server = new App({ pool, mode: 'test' }).express.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  async function request(method, path, body, status = 200) {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/v1/${path}`,
      {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    assert.equal(response.status, status);
    if (status !== 204) return (await response.json()).data;
  }
  const { id: boardId } = await request(
    'POST',
    'boards',
    { name: 'Teste' },
    201,
  );
  const add = (title) => request('POST', 'columns', { boardId, title }, 201);
  const columns = await Promise.all(['A', 'B', 'C'].map(add));
  columns.sort((a, b) => a.position - b.position);
  assert.deepEqual(
    columns.map((column) => column.position),
    [0, 1, 2],
  );
  const [first, hidden, last] = columns;
  const path = 'columns/' + last.id;
  await request('GET', path, undefined, 404);
  await request('DELETE', 'columns/' + hidden.id, undefined, 204);
  await request('PATCH', 'columns/' + hidden.id, { title: 'X' }, 404);
  await request('PATCH', path, {}, 400);
  await request('PATCH', path, { position: 3 }, 400);
  await request('PATCH', path, { position: 0, title: ' Pronto ' });
  const board = await request('GET', 'boards/' + boardId);
  assert.deepEqual(
    board.columns.map(({ name, position }) => [name, position]),
    [
      ['Pronto', 0],
      [first.title, 1],
    ],
  );
  assert.equal(
    (
      await pool.query('SELECT position FROM public.columns WHERE id=$1', [
        hidden.id,
      ])
    ).rows[0].position,
    2,
  );
  assert.equal((await add('D')).position, 3);
  assert.equal((await request('PATCH', path, { title: 'Fim' })).position, 0);
  assert.equal((await request('PATCH', path, { position: 3 })).title, 'Fim');
});
