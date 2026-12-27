import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutReviewNotes } from '../scripts/review-comments.mjs';

for (const [file, token] of [
  ['src/a.ts', '//'],
  ['scripts/x.mjs', '//'],
  ['x.sql', '--'],
  ['Dockerfile', '#'],
  ['compose.yaml', '#'],
]) {
  test(`Limpeza seletiva e idempotente em ${file}`, () => {
    const kept = `${token} permanente\r\nvalor ${token} @revisao: inline\r\n`;
    const original = `  ${token} @revisao: temporária\r\n${kept}${token} @revisao: última linha`;
    assert.equal(withoutReviewNotes(file, original), kept);
    assert.equal(withoutReviewNotes(file, kept), kept);
  });
}

test('Remove a nota CSS completa e mantém os comentários do tema', () => {
  const css = '/* permanente */\n:root { color: black; }';
  assert.equal(
    withoutReviewNotes('theme.css', `/* @revisao: contraste */\n${css}`),
    css,
  );
});

test('Preserva exemplos dos guias e textos em arquivos sem comentários', () => {
  const text = '// @revisao: exemplo\n';
  assert.equal(withoutReviewNotes('guia.md', text), text);
  assert.equal(withoutReviewNotes('package.json', text), text);
});
