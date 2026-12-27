import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectDatabase } from '@core/config/database';
import { createLogger } from '@core/config/logger';
import { createOpenApi } from '@core/docs/OpenApi';
import { ResourceIdSchema } from '@core/http/ResourceIdSchema';

test('Aceita somente UUID v4 como identificador de recurso', () => {
  const id = '07ea3421-10b2-4d58-a816-434091676965';
  assert.equal(ResourceIdSchema.parse(id), id);
  for (const invalid of [1, '1', id.replace('-4d58-', '-7d58-')]) {
    assert.equal(ResourceIdSchema.safeParse(invalid).success, false);
  }
  const schema = createOpenApi().components.schemas.ResourceId;
  assert.equal(schema.format, 'uuid');
  assert.match(id, new RegExp(schema.pattern));
});

test('PostgreSQL gera UUIDs v4 distintos quando o INSERT omite o ID', {
  skip: !process.env.TEST_DATABASE_URL,
}, async (context) => {
  const pool = await connectDatabase(
    { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL },
    createLogger(),
  );
  context.after(() => pool.end());
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TEMP TABLE resource_probe (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL
      )
    `);
    const { rows } = await client.query(
      'INSERT INTO resource_probe (name) VALUES ($1), ($2) RETURNING id',
      ['A', 'B'],
    );
    const ids = rows.map(({ id }) => ResourceIdSchema.parse(id));
    assert.notEqual(ids[0], ids[1]);
  } finally {
    client.release(true);
  }
});
