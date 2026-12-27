import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Pool } from 'pg';
import { migrate } from '../src/database/migrations.ts';

test('Serializa migrations, preserva o histórico e reverte falhas', {
  skip: !process.env.TEST_MIGRATION_DATABASE_URL,
}, async (context) => {
  const pool = new Pool({
    connectionString: process.env.TEST_MIGRATION_DATABASE_URL,
  });
  context.after(() => pool.end());
  const directory = await mkdtemp(join(tmpdir(), 'kanban-migrations-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const first = join(directory, '001_setup.sql');
  await writeFile(
    first,
    'CREATE TABLE migration_probe (id integer PRIMARY KEY);',
  );
  const results = await Promise.all([
    migrate(pool, directory),
    migrate(pool, directory),
  ]);
  assert.deepEqual(results.flat(), ['001_setup.sql']);
  assert.deepEqual(await migrate(pool, directory), []);

  await writeFile(
    join(directory, '002_insert.sql'),
    'INSERT INTO migration_probe VALUES (1);',
  );
  await writeFile(
    join(directory, '003_duplicate.sql'),
    'INSERT INTO migration_probe VALUES (1);',
  );
  await assert.rejects(migrate(pool, directory), { code: '23505' });
  assert.equal((await pool.query('SELECT * FROM migration_probe')).rowCount, 0);
  assert.equal(
    (await pool.query('SELECT * FROM schema_migrations')).rowCount,
    1,
  );
  await writeFile(first, 'SELECT 1;');
  await assert.rejects(migrate(pool, directory), /alterada/);
});
