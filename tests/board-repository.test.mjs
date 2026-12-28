import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { BoardRepository } from '@modules/boards/BoardRepository';
import { BoardService } from '@modules/boards/BoardService';

const board = { id: randomUUID(), name: 'Planejamento' };
const service = (result) =>
  new BoardService(new BoardRepository({ query: async () => result }));

test('Preserva listas vazias, trata ausência por ID e exige retorno do INSERT', async () => {
  const boards = service({ rows: [] });
  assert.deepEqual(await boards.list(), []);
  await assert.rejects(boards.find(board.id), { statusCode: 404 });
  await assert.rejects(boards.rename(board.id, board), { statusCode: 404 });
  await assert.rejects(boards.create(board), { statusCode: 502 });
});

test('Rejeita resultados ausentes, duplicados ou com filhos inválidos', async () => {
  for (const result of [
    undefined,
    {},
    { rows: null },
    { rows: [{ ...board, name: null }] },
  ]) {
    await assert.rejects(service(result).list(), { statusCode: 502 });
  }
  const duplicate = service({ rows: [board, board] });
  await assert.rejects(duplicate.create(board), { statusCode: 502 });
  await assert.rejects(duplicate.rename(board.id, board), { statusCode: 502 });
  const column = { ...board, position: 0, cards: [{ id: randomUUID() }] };
  await assert.rejects(
    service({ rows: [{ ...board, columns: [column] }] }).find(board.id),
    { statusCode: 502 },
  );
});

test('Falha na consulta não expõe detalhes do driver nem vira 404', async () => {
  const repository = new BoardRepository({
    query: async () => {
      throw new Error('detalhe interno');
    },
  });
  await assert.rejects(repository.find(board.id), {
    statusCode: 502,
    message: 'Erro ao salvar ou buscar dados.',
  });
});
