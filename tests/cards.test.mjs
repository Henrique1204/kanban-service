import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { CreateCardSchema, UpdateCardSchema } from '@modules/cards/CardSchema';
import { CardService } from '@modules/cards/CardService';
import { Pool } from 'pg';
import { App } from '../src/App.ts';

const columnId = 'd25900b3-c595-47ab-a40d-c9f1d81a8497';
test('Validação de escrita de cartões', () => {
  const input = { columnId, title: 'A' };
  for (const extra of [
    { position: 0 },
    { description: 'a\0b' },
    { title: '   ' },
    { description: 42 },
    { dueDate: '2026-02-30' },
  ]) {
    assert.equal(
      CreateCardSchema.safeParse({ ...input, ...extra }).success,
      false,
    );
  }
  for (const body of [
    {},
    { id: columnId },
    { position: -1 },
    { position: 1.2 },
    { closedAt: 'ontem' },
  ]) {
    assert.equal(UpdateCardSchema.safeParse(body).success, false);
  }
});

test('Cartão inválido retornado pelo banco causa rollback', async () => {
  const commands = [];
  const service = new CardService({
    connect: async () => ({
      async query(sql) {
        commands.push(sql);
        return { rows: [{ id: columnId }] };
      },
      release() {},
    }),
  });
  await assert.rejects(service.create({ columnId, title: 'A' }), {
    statusCode: 502,
  });
  assert.equal(commands.at(-1), 'ROLLBACK');
});

test('Markdown, edições parciais e ordenação por HTTP', {
  skip: !process.env.TEST_CARD_DATABASE_URL,
}, async (t) => {
  const pool = new Pool({
    connectionString: process.env.TEST_CARD_DATABASE_URL,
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
    return (await response.json()).data;
  }
  const post = (path, body) => request('POST', path, body, 201);
  const board = await post('boards', { name: 'Quadro' });
  const read = () => request('GET', `boards/${board.id}`);
  const addColumn = (title, boardId = board.id) =>
    post('columns', { boardId, title });
  const a = await addColumn('A');
  const b = await addColumn('B');
  const other = await addColumn(
    'C',
    (await post('boards', { name: 'Outro' })).id,
  );
  const description =
    "  ## SQL  \r\n\r\n```sql\n\tSELECT 'texto'; -- exemplo\n```\n  ";
  const create = (title) =>
    post('cards', {
      columnId: a.id,
      title,
      description,
      dueDate: '2027-02-15',
    });
  const cards = await Promise.all(['A', 'B', 'C'].map(create));
  cards.sort((x, y) => x.position - y.position);
  assert.deepEqual(
    cards.map((card) => card.position),
    [0, 1, 2],
  );
  const [first, second, last] = cards;
  assert.equal(first.description, description);
  assert.equal((await read()).columns[0].cards[0].description, description);
  const patch = (card, input, status) =>
    request('PATCH', `cards/${card.id}`, input, status);
  const closedAt = '2027-02-10T14:00:00.000Z';
  const moved = await patch(last, { position: 0, closedAt });
  assert.equal(Date.parse(moved.closedAt), Date.parse(closedAt));
  assert.equal(moved.dueDate, '2027-02-15');
  await patch(first, { columnId: other.id }, 404);
  await patch(first, { columnId: b.id, position: 1, title: 'Erro' }, 400);
  assert.equal((await read()).columns[0].cards[1].title, first.title);
  await patch(first, { columnId: b.id });
  await patch(second, { columnId: b.id, position: 0 });
  const updated = await patch(last, {
    title: ' Feito ',
    closedAt: null,
    dueDate: null,
    description: null,
  });
  assert.equal(updated.title, 'Feito');
  for (const key of ['closedAt', 'dueDate', 'description'])
    assert.equal(updated[key], null);
  const sql = "  UPDATE cards SET title = 'exemplo';\n\n";
  await patch(first, { description: sql });
  const snapshot = await read();
  assert.deepEqual(
    snapshot.columns.map((column) =>
      column.cards.map((card) => [card.id, card.position]),
    ),
    [
      [[last.id, 0]],
      [
        [second.id, 0],
        [first.id, 1],
      ],
    ],
  );
  assert.equal(snapshot.columns[1].cards[1].description, sql);
  assert.equal(snapshot.columns[1].cards[0].title, second.title);
  await pool.query('UPDATE public.cards SET deleted_at=now() WHERE id=$1', [
    second.id,
  ]);
  await patch(first, { position: 0 });
  assert.equal(
    (
      await pool.query('SELECT position FROM public.cards WHERE id=$1', [
        second.id,
      ])
    ).rows[0].position,
    1,
  );
  await patch(second, { title: 'X' }, 404);
  await pool.query('UPDATE public.columns SET deleted_at=now() WHERE id=$1', [
    b.id,
  ]);
  await patch(first, { title: 'X' }, 404);
  await request('POST', 'cards', { columnId: b.id, title: 'X' }, 404);
});
