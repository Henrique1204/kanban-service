import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectDatabase } from '@core/config/database';
import { createLogger } from '@core/config/logger';
import { createOpenApi } from '@core/docs/OpenApi';

test('Documenta deletedAt como instante UTC ou nulo', () => {
  const { deletedAt } =
    createOpenApi().components.schemas.AuditTimestamps.properties;
  assert.ok(deletedAt.anyOf.some((item) => item.format === 'date-time'));
  assert.ok(deletedAt.anyOf.some((item) => item.type === 'null'));
});

test('Oculta e restaura registros sem alterar a data de uma exclusão repetida', {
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
      CREATE TEMP TABLE deletion_probe (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        deleted_at timestamptz(3) DEFAULT NULL
      )
    `);
    const {
      rows: [record],
    } = await client.query(
      'INSERT INTO deletion_probe DEFAULT VALUES RETURNING *',
    );
    assert.equal(record.deleted_at, null);
    const params = [record.id];
    const find =
      'SELECT * FROM deletion_probe WHERE id = $1 AND deleted_at IS NULL';
    const remove = `UPDATE deletion_probe SET deleted_at = statement_timestamp()
      WHERE id = $1 AND deleted_at IS NULL RETURNING deleted_at`;
    const restore = `UPDATE deletion_probe SET deleted_at = NULL
      WHERE id = $1 AND deleted_at IS NOT NULL RETURNING *`;
    const deleted = await client.query(remove, params);
    assert.ok(deleted.rows[0].deleted_at instanceof Date);
    assert.equal((await client.query(find, params)).rowCount, 0);
    assert.equal((await client.query(remove, params)).rowCount, 0);
    const stored = await client.query('SELECT deleted_at FROM deletion_probe');
    assert.deepEqual(stored.rows, deleted.rows);
    assert.deepEqual((await client.query(restore, params)).rows, [record]);
    assert.deepEqual((await client.query(find, params)).rows, [record]);
    assert.equal((await client.query(restore, params)).rowCount, 0);
  } finally {
    client.release(true);
  }
});
