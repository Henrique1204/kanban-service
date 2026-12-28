import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateIgnores } from '../scripts/trivy-policy.mjs';

test('Recusa a antiga exceção trimestral do zlib1g após a troca para Alpine', () => {
  const pkg =
    'pkg:deb/debian/zlib1g@1.2.13.dfsg-1%2Bdeb12u1?arch=amd64&distro=debian-12.15&epoch=1';
  const check = (changes, date = '2027-03-27') =>
    validateIgnores(
      {
        vulnerabilities: [
          {
            id: 'CVE-2023-45853',
            purls: [pkg],
            statement:
              '2026-12-28 MiniZip ausente no pacote do Debian Bookworm.',
            expired_at: '2027-03-28T00:00:00Z',
            ...changes,
          },
        ],
      },
      date,
    );
  assert.throws(() => check({}));
  assert.throws(
    () => check({ purls: [pkg.split('?')[0]] }, '2027-01-01'),
    /prazo de um mês/,
  );
  assert.throws(() => check({}, '2027-03-28'));
  for (const changes of [
    { id: 'CVE-OTHER' },
    { purls: [pkg, 'pkg:npm/other@1.0.0'] },
    { purls: [pkg.replace('amd64', 'arm64')] },
    { purls: [pkg.replace('deb12u1', 'deb12u2')] },
    { purls: ['pkg:npm/other@1.0.0'] },
    { expired_at: '2027-03-29T00:00:00Z' },
    {
      statement: '2027-01-28 Nova revisão sem autorização trimestral.',
      expired_at: '2027-04-28T00:00:00Z',
    },
  ])
    assert.throws(() => check(changes));
});
