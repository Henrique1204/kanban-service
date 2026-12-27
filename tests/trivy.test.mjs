import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  nextMonth,
  summarize,
  validateIgnores,
} from '../scripts/trivy-policy.mjs';

const report = (result) => ({
  SchemaVersion: 2,
  ArtifactName: 'test',
  Results: [result],
});

test('Trivy bloqueia severidade alta ou crítica e apenas informa as menores', () => {
  for (const severity of ['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) {
    const { blocked } = summarize(
      report({ Vulnerabilities: [{ Severity: severity }] }),
    );
    assert.equal(blocked, ['HIGH', 'CRITICAL'].includes(severity));
  }
  assert.equal(
    summarize(
      report({ Misconfigurations: [{ Severity: 'HIGH', Status: 'FAIL' }] }),
    ).blocked,
    true,
  );
  assert.throws(() => summarize({}));
});

test('Bloqueia segredos de qualquer severidade sem imprimir o conteúdo', () => {
  const result = summarize(
    report({
      Secrets: [
        {
          RuleID: 'test',
          Severity: 'LOW',
          Match: 'private-value',
          Code: 'private-value',
        },
      ],
    }),
  );
  assert.equal(result.blocked, true);
  assert.doesNotMatch(JSON.stringify(result), /private-value/);
});

test('Exceções vencem após um mês de calendário em UTC', () => {
  assert.equal(nextMonth('2027-01-31'), '2027-02-28');
  assert.equal(nextMonth('2028-01-31'), '2028-02-29');
  assert.equal(nextMonth('2026-12-15'), '2027-01-15');
  assert.throws(() => nextMonth('2026-02-30'));
});

test('Recusa exceções globais, vencidas, sem justificativa ou com prazo estendido', () => {
  const check = (changes) =>
    validateIgnores(
      {
        vulnerabilities: [
          {
            id: 'CVE-TEST',
            paths: ['package-lock.json'],
            statement: '2026-12-01 Apenas para teste de validação da política.',
            expired_at: '2027-01-01T00:00:00Z',
            ...changes,
          },
        ],
      },
      '2026-12-15',
    );
  assert.equal(check({}), 1);
  assert.equal(validateIgnores({}), 0);
  for (const invalid of [
    { paths: ['*'] },
    { paths: [] },
    { statement: '' },
    { expired_at: '2027-01-01' },
    { expired_at: '2027-01-02T00:00:00Z' },
    { expired_at: undefined },
    {
      statement: '2026-11-15 Apenas para teste de validação da política.',
      expired_at: '2026-12-15T00:00:00Z',
    },
  ])
    assert.throws(() => check(invalid));
});
