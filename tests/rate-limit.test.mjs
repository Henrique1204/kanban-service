import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { App } from '../src/App.ts';

async function client(context, options) {
  const server = new App(options).express.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  return async (path, ip) => {
    const response = await fetch(base + path, {
      headers: { 'X-Forwarded-For': ip },
    });
    return {
      status: response.status,
      headers: response.headers,
      body: await response.json(),
    };
  };
}

test('Limita inclusive respostas 404 e ignora IPs enviados por clientes diretos', async (context) => {
  const get = await client(context, {
    mode: 'development',
    local: true,
    trustedProxies: [],
  });
  for (let i = 1; i <= 100; i++) {
    const response = await get('/api/unknown', `192.0.2.${i}`);
    assert.equal(response.status, 404);
  }
  const blocked = await get('/api/unknown', '192.0.2.101');
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, {
    error: {
      message: 'Muitas requisições. Tente novamente mais tarde.',
      code: 'TOO_MANY_REQUESTS',
    },
  });
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.match(blocked.headers.get('ratelimit'), /remaining=0/);
  assert.equal((await get('/api/health?probe=1', '192.0.2.101')).status, 200);
});

test('Separa clientes de um proxy autorizado e contabiliza /api/health em produção', async (context) => {
  const get = await client(context, {
    mode: 'production',
    trustedProxies: ['127.0.0.1'],
  });
  for (const [ip, remaining] of [
    ['192.0.2.1', 99],
    ['192.0.2.1', 98],
    ['192.0.2.2', 99],
  ]) {
    const response = await get('/api/health', ip);
    assert.equal(response.status, 404);
    assert.ok(
      response.headers.get('ratelimit').includes(`remaining=${remaining}`),
    );
  }
});
