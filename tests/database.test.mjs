import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { connectDatabase } from '@core/config/database';
import { createLogger } from '@core/config/logger';

test('Não cria pool sem configuração de banco', async () => {
  assert.equal(
    await connectDatabase({ NODE_ENV: 'test' }, createLogger()),
    undefined,
  );
});

test('Falha de conexão impede a inicialização sem revelar credenciais', () => {
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'src/server.ts'],
    {
      env: {
        NODE_ENV: 'test',
        DATABASE_URL: 'postgres://user:fake-secret@127.0.0.1:0/db',
      },
      encoding: 'utf8',
      timeout: 10000,
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Falha ao iniciar/);
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /fake-secret|postgres:\/\/|API iniciada/,
  );
});

test('Executa SQL parametrizado e encerra o pool PostgreSQL', {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const pool = await connectDatabase(
    {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
    },
    createLogger(),
  );
  try {
    const value = "Quadro d'equipe";
    const result = await pool.query('SELECT $1::text AS name', [value]);
    assert.equal(result.rows[0].name, value);
  } finally {
    await pool.end();
  }
  assert.equal(pool.ended, true);
});
