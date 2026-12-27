import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { AppError } from '@core/errors/AppError';
import { errorHandler } from '@core/middlewares/ErrorHandler';
import express from 'express';

for (const [error, status, message, code] of [
  [new AppError(404), 404, 'Dados não encontrados.', 'NOT_FOUND'],
  [
    new AppError(404, 'Quadro não encontrado.'),
    404,
    'Quadro não encontrado.',
    'NOT_FOUND',
  ],
  [
    new AppError(404, 'Quadro não encontrado.', 'BOARD_NOT_FOUND'),
    404,
    'Quadro não encontrado.',
    'BOARD_NOT_FOUND',
  ],
  [
    new Error('Detalhes internos'),
    500,
    'Erro interno do servidor.',
    'INTERNAL_SERVER_ERROR',
  ],
]) {
  test(`HTTP ${status} — ${message}`, async (context) => {
    const app = express();
    app.get('/', () => {
      throw error;
    });
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    context.after(() => server.close());
    await once(server, 'listening');

    const response = await fetch(`http://127.0.0.1:${server.address().port}/`);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error: { message, code } });
  });
}

test('Encaminha o erro quando os cabeçalhos já foram enviados', () => {
  const error = new Error();
  const forwarded = [];
  errorHandler(error, {}, { headersSent: true }, (value) =>
    forwarded.push(value),
  );
  assert.deepEqual(forwarded, [error]);
});
