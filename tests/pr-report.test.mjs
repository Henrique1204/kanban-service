import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publish, summarizeFailure } from '../scripts/pr-report.mjs';

test('Separa falha operacional de bloqueios e omite o conteúdo de segredos', () => {
  const denied = summarizeFailure(
    'trivy',
    'LOW DS-0026 Dockerfile\nopen /api.tar: permission denied',
  );
  assert.match(denied, /permissão/);
  const report = summarizeFailure(
    'trivy',
    'fs sem exceções 1 achados\nHIGH CVE-2023-45853 pkg\nfs com exceções 0 achados\nimage sem exceções 2 achados\nSECRET secret-key private-value\nCRITICAL CVE-2026-12345 pkg',
  );
  assert.match(report, /CRITICAL 1/);
  assert.match(report, /SECRET 1/);
  assert.doesNotMatch(report, /45853|private-value|secret-key/);
});

test('Publica apenas contagens e arquivos dos testes que falharam', () => {
  const message = summarizeFailure(
    'tests',
    '✖ test at tests/env.test.mjs:12:4\npassword=private-value\nℹ pass 77\nℹ fail 1\nℹ skipped 0',
  );
  assert.match(message, /env.test.mjs/);
  assert.match(message, /Falhas: 1/);
  assert.doesNotMatch(message, /private-value/);
});

test('Atualiza somente o comentário do bot e a label do check para o SHA atual', async (t) => {
  const run = {
    event: 'pull_request',
    name: 'Testes da API',
    id: 12,
    workflow_id: 3,
    run_attempt: 1,
    head_sha: 'abc123',
    head_branch: 'feat/a',
    head_repository: { full_name: 'owner/repo', id: 8 },
    conclusion: 'success',
  };
  const pr = {
    state: 'open',
    head: {
      sha: run.head_sha,
      repo: run.head_repository,
      ref: run.head_branch,
    },
    number: 7,
  };
  const writes = [];
  const runs = [];
  const comments = [];
  t.mock.method(globalThis, 'fetch', async (url, opts = {}) => {
    const path = String(url)
      .split(`/repos/${process.env.GITHUB_REPOSITORY}/`)
      .at(-1);
    if (opts.method !== 'GET') {
      writes.push([opts.method, path, JSON.parse(opts.body ?? 'null')]);
      return Response.json({});
    }
    if (path.startsWith('pulls?')) return Response.json([pr]);
    if (path.startsWith('actions/workflows'))
      return Response.json({ workflow_runs: runs });
    if (path.startsWith('pulls/')) return Response.json(pr);
    if (path.startsWith('issues/7/comments')) return Response.json(comments);
    return Response.json({});
  });
  await publish(run);
  assert.equal(writes.length, 3);
  assert.deepEqual(writes[0][2], { labels: ['tests:ok'] });
  assert.equal(writes[1][1], 'issues/7/labels/tests%3Anok');
  assert.equal(writes[2][1], 'issues/7/comments');
  comments.push({
    id: 18,
    body: writes[2][2].body,
    user: { login: 'github-actions[bot]' },
  });
  writes.length = 0;
  await publish({ ...run, conclusion: 'timed_out' });
  assert.deepEqual(writes[0][2], { labels: ['tests:nok'] });
  assert.equal(writes[2][1], 'issues/comments/18');
  assert.equal(writes[2][0], 'PATCH');
  writes.length = 0;
  await publish({ ...run, head_sha: 'antigo' });
  await publish({ ...run, event: 'push' });
  await publish({ ...run, conclusion: 'cancelled' });
  runs.push({ ...run, run_attempt: 2 });
  await publish(run);
  assert.equal(writes.length, 0);
});
