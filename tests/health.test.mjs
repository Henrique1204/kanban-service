import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, test } from 'node:test';
import { env } from '@core/config/env';
import { App } from '../src/App.ts';

const server = new App({ local: true }).express.listen(0, '127.0.0.1');
await once(server, 'listening');
after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;

for (const path of ['/api/health', '/api/unknown']) {
  test(`Cabeçalhos de segurança em ${path}`, async () => {
    const response = await fetch(base + path);
    const { headers } = response;
    assert.equal(headers.has('x-powered-by'), false);
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.ok(headers.has('content-security-policy'));
    if (env.NODE_ENV === 'production') {
      assert.match(
        headers.get('strict-transport-security'),
        /^max-age=[1-9]\d*$/,
      );
    } else {
      assert.equal(headers.has('strict-transport-security'), false);
    }
    await response.body.cancel();
  });
}

for (const [mode, local, status] of [
  ['development', true, 200],
  ['development', false, 404],
  ['test', true, 404],
  ['production', false, 404],
  ['production', true, 404],
]) {
  test(`GET /api/health em ${mode} (local=${local}) retorna ${status}`, async (context) => {
    const app = new App({ mode, local });
    const listener = app.express.listen(0, '127.0.0.1');
    context.after(() => listener.close());
    await once(listener, 'listening');
    for (const path of ['/api/health', '/api/health?probe=1']) {
      const response = await fetch(
        `http://127.0.0.1:${listener.address().port}${path}`,
      );
      assert.equal(response.status, status);
      assert.deepEqual(
        await response.json(),
        status === 200
          ? { data: { status: 'ok' } }
          : { error: { message: 'Not found', code: 'NOT_FOUND' } },
      );
    }
  });
}

for (const [method, path] of [
  ['GET', '/api/unknown'],
  ['GET', '/api/health/'],
  ['GET', '/API/health'],
  ['POST', '/api/health'],
  ['HEAD', '/api/health'],
  ['OPTIONS', '/api/health'],
]) {
  test(`${method} ${path} returns 404`, async () => {
    const response = await fetch(base + path, { method });
    assert.equal(response.status, 404);
    if (method !== 'HEAD') {
      assert.deepEqual(await response.json(), {
        error: { message: 'Not found', code: 'NOT_FOUND' },
      });
    }
  });
}
