import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { connectDatabase } from '@core/config/database';
import { createLogger } from '@core/config/logger';
import { createOpenApi } from '@core/docs/OpenApi';
import { success } from '@core/http/responses';
import express from 'express';

test('Serializa instantes em UTC sem deslocar datas de calendário', async (context) => {
  const app = express();
  app.get('/', (_request, response) => {
    response.json(
      success({
        createdAt: new Date('2026-12-14T23:30:00-03:00'),
        updatedAt: new Date('2026-12-15T05:00:00.123+02:00'),
        dueDate: '2026-12-14',
      }),
    );
  });
  const server = app.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/`);
  const { data } = await response.json();
  assert.deepEqual(data, {
    createdAt: '2026-12-15T02:30:00.000Z',
    updatedAt: '2026-12-15T03:00:00.123Z',
    dueDate: '2026-12-14',
  });
  const schema = createOpenApi().components.schemas.AuditTimestamps;
  for (const key of ['createdAt', 'updatedAt']) {
    assert.equal(schema.properties[key].format, 'date-time');
    assert.match(data[key], new RegExp(schema.properties[key].pattern));
  }
});

test('PostgreSQL usa UTC, preserva created_at e atualiza updated_at', {
  skip: !process.env.TEST_DATABASE_URL,
}, async (context) => {
  const pool = await connectDatabase(
    {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
    },
    createLogger(),
  );
  context.after(() => pool.end());
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    assert.equal(
      (await client.query('SHOW TIME ZONE')).rows[0].TimeZone,
      'UTC',
    );
    const existing = await client.query(
      "SELECT to_regprocedure('public.set_audit_timestamps()') AS trigger_fn",
    );
    if (!existing.rows[0].trigger_fn) {
      const sql = await readFile(
        'database/migrations/002_audit_timestamps.sql',
        'utf8',
      );
      await client.query(sql);
    }
    await client.query(`
      CREATE TEMP TABLE audit_probe (
        created_at timestamptz(3) NOT NULL,
        updated_at timestamptz(3) NOT NULL
      );
      CREATE TRIGGER audit_timestamps BEFORE INSERT OR UPDATE ON audit_probe
      FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();
    `);
    const {
      rows: [first],
    } = await client.query(
      'INSERT INTO audit_probe DEFAULT VALUES RETURNING *',
    );
    assert.deepEqual(first.created_at, first.updated_at);
    await client.query('SELECT pg_sleep(0.01)');
    const {
      rows: [last],
    } = await client.query(
      "UPDATE audit_probe SET created_at = 'epoch', updated_at = 'epoch' RETURNING *",
    );
    assert.deepEqual(last.created_at, first.created_at);
    assert.ok(last.updated_at > first.updated_at);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
