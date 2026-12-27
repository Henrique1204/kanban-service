import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createLogger } from '@core/config/logger';
import { errorHandler } from '@core/middlewares/ErrorHandler';
import { requestLogger } from '@core/middlewares/RequestLogger';
import express from 'express';
import { App } from '../src/App.ts';

const secret = 'fake-secret-782';

function capture() {
  const entries = [];
  const logger = createLogger(false, {
    write: (line) => entries.push(JSON.parse(line)),
  });
  return { logger, entries };
}

async function listen(context, app) {
  const server = app.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test('Correlaciona respostas e logs sem aceitar IDs nem URLs do cliente', async (context) => {
  const { logger, entries } = capture();
  const base = await listen(
    context,
    new App({ mode: 'development', local: true, logger }).express,
  );
  for (const path of ['/api/health', `/api/${secret}`]) {
    const response = await fetch(`${base}${path}?token=${secret}`, {
      headers: {
        authorization: secret,
        cookie: secret,
        'x-request-id': secret,
      },
    });
    await response.text();
    const entry = entries.at(-1);
    assert.equal(entry.requestId, response.headers.get('x-request-id'));
    assert.match(entry.requestId, /^[a-f0-9-]{36}$/);
    assert.equal(entry.statusCode, response.status);
    assert.equal(entry.method, 'GET');
    assert.ok(entry.durationMs >= 0);
  }
  assert.deepEqual(
    entries.map((entry) => entry.level),
    [30, 40],
  );
  assert.notEqual(entries[0].requestId, entries[1].requestId);
  assert.doesNotMatch(JSON.stringify(entries), new RegExp(secret));
});

test('Registra 500 sem expor parâmetros, corpo ou mensagem da exceção', async (context) => {
  const { logger, entries } = capture();
  const app = express();
  app.use(requestLogger(logger));
  app.post('/boards/:id', express.json(), (request) => {
    throw new Error(request.body.password);
  });
  app.use(errorHandler);
  const base = await listen(context, app);
  const response = await fetch(`${base}/boards/${secret}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: secret }),
  });
  await response.text();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].level, 50);
  assert.equal(entries[0].statusCode, 500);
  assert.equal(entries[0].route, '/boards/:id');
  assert.doesNotMatch(JSON.stringify(entries), new RegExp(secret));
});

test('Remove campos sensíveis explícitos em logs estruturados', () => {
  const { logger, entries } = capture();
  logger.info({
    env: { KEY: secret },
    token: secret,
    user: { password: secret },
    req: { headers: { cookie: secret } },
  });
  assert.doesNotMatch(JSON.stringify(entries), new RegExp(secret));
});
