import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { App } from '../src/App.ts';

async function serve(context, mode, local) {
  const app = new App({ mode, local });
  const server = app.express.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}/api/docs`;
}

test('Swagger local serve interface, scripts e contrato OpenAPI', async (context) => {
  const base = await serve(context, 'development', true);
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.equal(page.url, `${base}/`);
  assert.match(await page.text(), /swagger-ui-bundle.js/);
  assert.match(
    page.headers.get('content-security-policy'),
    /connect-src 'self'/,
  );
  const init = await (await fetch(`${base}/swagger-ui-init.js`)).text();
  assert.match(init, /\/api\/docs\/openapi.json/);
  assert.match(init, /"validatorUrl":\s*null/);
  for (const file of [
    'swagger-ui-bundle.js',
    'swagger-ui-standalone-preset.js',
    'swagger-ui.css',
  ]) {
    const asset = await fetch(`${base}/${file}`);
    assert.equal(asset.status, 200);
    await asset.body.cancel();
  }
  const spec = await (await fetch(`${base}/openapi.json`)).json();
  assert.equal(spec.openapi, '3.1.0');
  assert.deepEqual(Object.keys(spec.paths), [
    '/api/health',
    '/api/v1/boards',
    '/api/v1/boards/{id}',
    '/api/v1/columns',
    '/api/v1/columns/{id}',
    '/api/v1/cards',
    '/api/v1/cards/{id}',
  ]);
  const success = spec.paths['/api/health'].get.responses[200];
  assert.deepEqual(success.content['application/json'].example, {
    data: { status: 'ok' },
  });
  const board = spec.components.schemas.CreateBoard;
  assert.deepEqual(board.required, ['name']);
  assert.equal(board.properties.name.minLength, 1);
  assert.equal(board.properties.name.maxLength, 100);
  assert.equal(
    spec.components.responses.NotFound.content['application/json'].example.error
      .message,
    'Not found',
  );
});

for (const [mode, local] of [
  ['production', true],
  ['production', false],
  ['test', true],
  ['development', false],
]) {
  test(`Oculta Swagger em ${mode} com local=${local}`, async (context) => {
    const base = await serve(context, mode, local);
    for (const path of [
      '',
      '/',
      '/openapi.json',
      '/swagger-ui-init.js',
      '/swagger-ui.css',
    ]) {
      const response = await fetch(base + path, { redirect: 'manual' });
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), {
        error: { message: 'Not found', code: 'NOT_FOUND' },
      });
    }
  });
}
