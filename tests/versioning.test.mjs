import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { App } from '../src/App.ts';

test('Expõe rotas de negócio apenas em /api/v1 e mantém infraestrutura fora da versão', async (context) => {
  const app = new App({ mode: 'development', local: true });
  app.v1.get('/probe', (_request, response) => response.sendStatus(204));
  const server = app.express.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const response = await fetch(`${base}/api/v1/probe`);
  assert.equal(response.status, 204);
  assert.ok(response.headers.has('ratelimit'));

  for (const path of [
    '/api/probe',
    '/api/v2/probe',
    '/api/v1/health',
    '/api/v1/docs/',
    '/api/v1/docs/openapi.json',
  ]) {
    const result = await fetch(base + path, { redirect: 'manual' });
    assert.equal(result.status, 404, path);
    assert.equal((await result.json()).error.code, 'NOT_FOUND');
  }
});
