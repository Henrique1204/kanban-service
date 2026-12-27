import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paginated, success } from '@core/http/responses';

test('Retorna o recurso em data sem repetir o status HTTP', () => {
  assert.deepEqual(success({ id: 1 }), { data: { id: 1 } });
});

test('Preserva o total da consulta mesmo em uma página vazia', () => {
  assert.deepEqual(paginated([], { page: 3, limit: 10, total: 15 }), {
    data: [],
    pagination: { page: 3, limit: 10, total: 15 },
  });
});
