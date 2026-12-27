import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relatedTests } from '../scripts/related-tests.mjs';

const select = (...files) => relatedTests(process.cwd(), files);

test('Seleciona testes editados mesmo junto de documentação', () => {
  assert.deepEqual(select('README.md'), []);
  assert.deepEqual(select('website/docs/testes.md', 'tests/env.test.mjs'), [
    'tests/env.test.mjs',
  ]);
});

test('Segue fixtures, aliases e dependências indiretas sem repetir testes', () => {
  assert.deepEqual(select('tests/fixtures/shutdown.mjs'), [
    'tests/shutdown.test.mjs',
  ]);
  const chosen = select(
    'src/modules/boards/BoardSchema.ts',
    'tests/boards.test.mjs',
  );
  assert.ok(chosen.includes('tests/docs.test.mjs'));
  assert.equal(
    chosen.filter((file) => file === 'tests/boards.test.mjs').length,
    1,
  );
  assert.ok(!chosen.includes('tests/trivy.test.mjs'));
});

test('Seleciona toda a suíte quando a resolução de pacotes muda', () => {
  const chosen = select('package-lock.json');
  assert.ok(chosen.includes('tests/health.test.mjs'));
  assert.ok(chosen.includes('tests/trivy.test.mjs'));
  assert.ok(chosen.includes('tests/related-tests.test.mjs'));
});
