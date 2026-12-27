import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { errorHandler } from '@core/middlewares/ErrorHandler';
import { CreateBoardSchema } from '@modules/boards/BoardSchema';
import express from 'express';

test('Remove espaços antes de validar o limite de 100 caracteres', () => {
  const name = 'a'.repeat(100);
  assert.deepEqual(CreateBoardSchema.parse({ name: ` ${name} ` }), { name });
});

for (const body of [{}, { name: 42 }, { name: 'a'.repeat(101) }]) {
  test(`Rejeita entrada inválida: ${JSON.stringify(body)}`, () => {
    assert.equal(CreateBoardSchema.safeParse(body).success, false);
  });
}

test('Responde 400 com o campo e a mensagem de validação do Zod', async (context) => {
  const app = express();
  app.post('/', express.json(), (request, response) => {
    response.json(CreateBoardSchema.parse(request.body));
  });
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');

  const response = await fetch(`http://127.0.0.1:${server.address().port}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: '   ' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: {
      message: 'Dados inválidos.',
      code: 'VALIDATION_ERROR',
      issues: [{ path: ['name'], message: 'O nome do quadro é obrigatório.' }],
    },
  });
});
