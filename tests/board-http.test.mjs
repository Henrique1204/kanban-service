import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { CreateBoardSchema } from '@modules/boards/BoardSchema';
import { Client } from 'pg';
import { App } from '../src/App.ts';

const injections = [
  "' OR 1=1 --",
  "x'); DROP TABLE boards; --",
  'x UNION SELECT 1',
];
test('Zod diferencia nomes com apóstrofo de sequências SQL suspeitas', () => {
  assert.deepEqual(CreateBoardSchema.parse({ name: "  D'Ávila  " }), {
    name: "D'Ávila",
  });
  for (const name of injections)
    assert.equal(CreateBoardSchema.safeParse({ name }).success, false);
});

test('Quadros por HTTP com PostgreSQL', {
  skip: !process.env.TEST_DATABASE_URL,
}, async (t) => {
  const client = new Client({
    connectionString: process.env.TEST_DATABASE_URL,
  });
  await client.connect();
  t.after(async () => {
    try {
      await client.query('ROLLBACK');
    } finally {
      await client.end();
    }
  });
  await client.query('BEGIN');
  if (
    !(
      await client.query(
        "SELECT to_regprocedure('public.set_audit_timestamps()') AS fn",
      )
    ).rows[0].fn
  ) {
    await client.query(
      await readFile('database/migrations/002_audit_timestamps.sql', 'utf8'),
    );
  }
  if (
    !(await client.query("SELECT to_regclass('public.boards') AS boards"))
      .rows[0].boards
  ) {
    await client.query(
      await readFile(
        'database/migrations/003_boards_columns_cards.sql',
        'utf8',
      ),
    );
  }
  await client.query(
    'UPDATE public.boards SET deleted_at=now() WHERE deleted_at IS NULL',
  );
  const server = new App({ pool: client, mode: 'test' }).express.listen(
    0,
    '127.0.0.1',
  );
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/boards';
  async function request(method, status, path = '', body) {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await res.json();
    assert.equal(res.status, status, JSON.stringify(payload));
    return payload;
  }
  await t.test('GET geral vazio', async () =>
    assert.deepEqual(await request('GET', 200), { data: [] }),
  );
  const { data: board } = await request('POST', 201, '', {
    name: "  D'Ávila  ",
  });
  const path = '/' + board.id;
  await t.test('POST cria com nome normalizado', () =>
    assert.deepEqual(board, { id: board.id, name: "D'Ávila" }),
  );
  for (const method of ['POST', 'PATCH']) {
    for (const body of [
      { name: 42 },
      { name: '' },
      { name: '   ' },
      {},
      { name: 'a'.repeat(101) },
      { name: 'Ok', id: board.id },
      ...injections.map((name) => ({ name })),
    ]) {
      await t.test(method + ' rejeita ' + JSON.stringify(body), async () => {
        const { error } = await request(
          method,
          400,
          method === 'POST' ? '' : path,
          body,
        );
        assert.equal(error.code, 'VALIDATION_ERROR');
      });
    }
  }
  for (const method of ['PATCH', 'GET']) {
    await t.test(
      method + ' distingue UUID inválido de inexistente',
      async () => {
        const body = method === 'PATCH' ? { name: 'Novo' } : undefined;
        assert.equal(
          (await request(method, 400, '/invalido', body)).error.code,
          'VALIDATION_ERROR',
        );
        assert.equal(
          (await request(method, 404, '/' + randomUUID(), body)).error.code,
          'BOARD_NOT_FOUND',
        );
      },
    );
  }
  await t.test(
    'GET individual preserva quadro sem colunas após entradas inválidas',
    async () =>
      assert.deepEqual(await request('GET', 200, path), {
        data: { ...board, columns: [] },
      }),
  );
  const renamed = { id: board.id, name: 'Novo' };
  await t.test('PATCH altera apenas o nome', async () =>
    assert.deepEqual(await request('PATCH', 200, path, { name: ' Novo ' }), {
      data: renamed,
    }),
  );
  const { data: other } = await request('POST', 201, '', { name: 'Outro' });
  await t.test('GET geral retorna somente id e name', async () =>
    assert.deepEqual(await request('GET', 200), { data: [renamed, other] }),
  );
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()].sort();
  await client.query(
    `INSERT INTO public.columns(id,board_id,name,position) VALUES ($1,$4,'C',2),($2,$4,'B',0),($3,$4,'A',0)`,
    [c, b, a, board.id],
  );
  const columns = [
    { id: a, name: 'A', position: 0, cards: [] },
    { id: b, name: 'B', position: 0, cards: [] },
    { id: c, name: 'C', position: 2, cards: [] },
  ];
  await t.test('GET ordena colunas sem cartões', async () =>
    assert.deepEqual(await request('GET', 200, path), {
      data: { ...renamed, columns },
    }),
  );
  await client.query(
    `INSERT INTO public.cards(id,column_id,title,position) VALUES ($1,$3,'último',4),($2,$3,'segundo',1),($3,$3,'primeiro',1)`,
    [c, b, a],
  );
  await client.query(
    "INSERT INTO public.cards(column_id,title,position,deleted_at) VALUES ($1,'oculto',0,now())",
    [a],
  );
  await t.test(
    'GET ordena cartões ativos dentro da respectiva coluna',
    async () => {
      const { data } = await request('GET', 200, path);
      assert.deepEqual(
        data.columns.map((col) => col.id),
        [a, b, c],
      );
      assert.deepEqual(
        data.columns.map((col) =>
          col.cards.map((k) => [k.id, k.title, k.position]),
        ),
        [
          [
            [a, 'primeiro', 1],
            [b, 'segundo', 1],
            [c, 'último', 4],
          ],
          [],
          [],
        ],
      );
      assert.deepEqual(
        (await request('GET', 200, '/' + other.id)).data.columns,
        [],
      );
    },
  );
});
