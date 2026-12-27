import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const secret = 'fake-secret-7942';
const config = new URL('../src/core/config/env.ts', import.meta.url);

function runConfig(context, { file, variables, local = true } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'kanban-config-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  if (file !== undefined) writeFileSync(join(cwd, '.env'), file);
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `import { env } from '${config}';
     console.log(JSON.stringify({ env, extra: process.env.EXTRA }));`,
      '--',
      'probe',
      ...(local ? ['--local-env'] : []),
    ],
    { cwd, encoding: 'utf8', env: { ...variables, PRIVATE_TOKEN: secret } },
  );
  assert.ifError(result.error);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(secret));
  return result;
}

test('Aceita apenas IPs explícitos na lista de proxies', (context) => {
  const valid = runConfig(context, {
    variables: { TRUSTED_PROXY_IPS: '192.0.2.1, ::1' },
  });
  assert.equal(valid.status, 0, valid.stderr);
  assert.deepEqual(JSON.parse(valid.stdout).env.TRUSTED_PROXY_IPS, [
    '192.0.2.1',
    '::1',
  ]);
  const invalid = runConfig(context, {
    variables: { TRUSTED_PROXY_IPS: '0.0.0.0/0' },
  });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Configuração inválida: TRUSTED_PROXY_IPS/);
});

test('Rejeita URLs inválidas e opções de conexão sem expor a senha', (context) => {
  for (const DATABASE_URL of [
    `https://user:${secret}@localhost/db`,
    `postgresql://user:${secret}@localhost/db?sslmode=disable`,
  ]) {
    const result = runConfig(context, { variables: { DATABASE_URL } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Configuração inválida: DATABASE_URL/);
  }
});

test('Usa os padrões sem arquivo local', (context) => {
  const result = runConfig(context);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    env: { PORT: 3001, NODE_ENV: 'development' },
  });
});

test('Prioriza o processo e não exporta chaves extras do arquivo', (context) => {
  const result = runConfig(context, {
    file: `PORT=1234\nNODE_ENV=test\nEXTRA=${secret}`,
    variables: { PORT: '65535' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    env: { PORT: 65535, NODE_ENV: 'test' },
  });
});

test('Ignora o arquivo sem a opção local ou em produção', (context) => {
  for (const options of [
    { local: false },
    { variables: { NODE_ENV: 'production' } },
  ]) {
    const result = runConfig(context, { file: 'PORT=0', ...options });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).env.PORT, 3001);
  }
});

test('Falha sem revelar valores inválidos nos logs', (context) => {
  for (const PORT of ['0', '65536', '1.5', secret]) {
    const result = runConfig(context, {
      variables: { PORT, NODE_ENV: secret },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Configuração inválida: PORT, NODE_ENV/);
  }
});
