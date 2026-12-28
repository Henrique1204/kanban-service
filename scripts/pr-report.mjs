import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const checks = {
  'Testes da API': 'tests',
  'Segurança da API': 'trivy',
};

export function summarizeFailure(kind, log, step) {
  if (kind === 'tests') {
    if (step === 'Preparar banco de migrations')
      return 'Falha ao preparar o banco de migrations.';
    if (step?.includes('pnpm install'))
      return 'Falha na instalação das dependências com o lockfile congelado.';
    if (step && step !== 'Executar suíte completa')
      return 'Falha na preparação do ambiente de testes. Confira o PostgreSQL e o Node no log.';
    const counts = ['pass', 'fail', 'skipped'].map(
      (key) => log.match(new RegExp(`(?:ℹ|#) ${key} (\\d{1,7})\\b`))?.[1],
    );
    const names = [
      ...new Set(
        Array.from(
          log.matchAll(
            /(?:test at |✖ |not ok \d+ - )[^\r\n]{0,240}?tests[\\/]([a-zA-Z0-9.-]{1,100}\.test\.mjs)/g,
          ),
          (m) => m[1],
        ),
      ),
    ].slice(0, 6);
    const summary = counts.every(Boolean)
      ? `Aprovados: ${counts[0]} · Falhas: ${counts[1]} · Ignorados: ${counts[2]}.`
      : 'A suíte não terminou com sucesso.';
    return (
      summary +
      (names.length ? ` Arquivos com falha: ${names.join(', ')}.` : '')
    );
  }
  if (log.includes('open /api.tar: permission denied'))
    return 'Análise incompleta. O Trivy não conseguiu ler /api.tar por falta de permissão.';
  if (log.includes('Verificação incompleta.') || log.includes('exit code 2.')) {
    if (log.includes('Falha em docker build'))
      return 'Análise incompleta. Falha ao construir a imagem de produção.';
    if (log.includes('Falha em docker image'))
      return 'Análise incompleta. Falha ao exportar a imagem de produção.';
    if (log.includes('Revalide a exceção'))
      return 'Análise incompleta. Revise a validade das exceções do Trivy.';
    return 'Análise incompleta. Confira a política, o Docker e o download das bases no log.';
  }
  const targets = new Map();
  let target;
  for (const line of log.split('\n')) {
    const match = line.match(/\b(fs|image) (?:sem|com) exceções \d+ achados/);
    if (match) {
      target = match[1];
      targets.set(target, []);
      continue;
    }
    const hit = line.match(/(?:^|\s)(HIGH|CRITICAL|SECRET) (\S+)/);
    if (hit && target) targets.get(target).push([hit[1], hit[2]]);
  }
  const messages = [];
  for (const [key, rows] of targets) {
    if (!rows.length) continue;
    const ids = [
      ...new Set(
        rows
          .filter(
            ([s, id]) =>
              s !== 'SECRET' &&
              /^(?:CVE-\d{4}-\d{4,10}|GHSA-[a-z0-9-]{14}|[A-Z]{2,8}-\d{3,8})$/.test(
                id,
              ),
          )
          .map((r) => r[1]),
      ),
    ].slice(0, 5);
    const counts = ['CRITICAL', 'HIGH', 'SECRET'].map(
      (s) => `${s} ${rows.filter((r) => r[0] === s).length}`,
    );
    messages.push(
      `${key === 'fs' ? 'Arquivos' : 'Imagem'} — ${counts.join(' · ')}${ids.length ? ` — ${ids.join(', ')}` : ''}`,
    );
  }
  return (
    messages.join('\n\n') ||
    'Não foi possível concluir a verificação de segurança. Consulte a etapa com falha.'
  );
}

async function request(path, method = 'GET', body, allowed = []) {
  const res = await fetch(
    `${process.env.GITHUB_API_URL}/repos/${process.env.GITHUB_REPOSITORY}${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${process.env.GH_TOKEN}`,
        Accept: 'application/vnd.github+json',
      },
      body: JSON.stringify(body),
      redirect: 'manual',
    },
  );
  if (allowed.includes(res.status)) return null;
  if (res.status === 403) {
    console.warn('GitHub recusou a operação', {
      requestId: res.headers.get('x-github-request-id'),
      acceptedPermissions: res.headers.get('x-accepted-github-permissions'),
      remaining: res.headers.get('x-ratelimit-remaining'),
      retryAfter: res.headers.get('retry-after'),
    });
  }
  if (!res.ok)
    throw new Error(
      `GitHub API retornou HTTP ${res.status} em ${method} ${path.split('?')[0]}`,
    );
  return res.status === 204 ? null : res.json();
}

async function failure(run, kind) {
  try {
    const { jobs } = await request(
      `/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`,
    );
    const job = jobs.find((j) => j.name === `kanban-service-${kind}`);
    if (job) {
      const step = job.steps?.find((s) => s.conclusion === 'failure')?.name;
      const res = await fetch(
        `${process.env.GITHUB_API_URL}/repos/${process.env.GITHUB_REPOSITORY}/actions/jobs/${job.id}/logs`,
        {
          headers: { Authorization: `Bearer ${process.env.GH_TOKEN}` },
          redirect: 'manual',
        },
      );
      let log = '';
      if (res.status === 302) {
        const url = new URL(res.headers.get('location'));
        if (url.protocol === 'https:') {
          const result = await fetch(url, {
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
          });
          if (result.ok) log = stripVTControlCharacters(await result.text());
        }
      }
      return summarizeFailure(kind, log, step);
    }
  } catch {
    console.warn('Detalhes do job indisponíveis.');
  }
  return 'Falha na execução. Abra o log para identificar a etapa afetada.';
}

export async function publish(run) {
  const kind = Object.hasOwn(checks, run.name) ? checks[run.name] : null;
  if (
    !kind ||
    run.event !== 'pull_request' ||
    !run.head_repository ||
    ![
      'success',
      'failure',
      'timed_out',
      'startup_failure',
      'action_required',
    ].includes(run.conclusion)
  )
    return;
  const ok = run.conclusion === 'success';
  const label = kind + (ok ? ':ok' : ':nok');
  const opposite = kind + (ok ? ':nok' : ':ok');
  const marker = `<!-- kanban-ci-${kind} -->`;
  const detail = ok
    ? kind === 'tests'
      ? 'Suíte concluída com sucesso.'
      : 'Análise concluída sem bloqueios.'
    : run.conclusion === 'timed_out'
      ? 'Tempo limite excedido.'
      : await failure(run, kind);
  const link = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${run.id}/attempts/${run.run_attempt}`;
  const body = [
    marker,
    `### ${kind === 'tests' ? 'Testes' : 'Trivy'} · ${ok ? 'Aprovado' : 'Falha'}`,
    detail,
    `Commit ${run.head_sha.slice(0, 12)} · [Ver execução](${link})`,
  ].join('\n\n');
  const head = `${run.head_repository.full_name.split('/')[0]}:${run.head_branch}`;
  const prs = await request(
    `/pulls?state=open&head=${encodeURIComponent(head)}&per_page=100`,
  );
  for (const pr of prs) {
    if (
      pr.head.sha !== run.head_sha ||
      pr.head.repo?.id !== run.head_repository.id ||
      pr.head.ref !== run.head_branch
    )
      continue;
    if (
      run.pull_requests?.length &&
      !run.pull_requests.some((p) => p.number === pr.number)
    )
      continue;
    const issue = `/issues/${pr.number}`;
    let previous;
    for (let page = 1; !previous; page++) {
      const comments = await request(
        `${issue}/comments?per_page=100&page=${page}`,
      );
      previous = comments.find(
        (c) =>
          c.user?.login === 'github-actions[bot]' && c.body?.startsWith(marker),
      );
      if (comments.length < 100) break;
    }
    const runs = await request(
      `/actions/workflows/${run.workflow_id}/runs?event=pull_request&head_sha=${run.head_sha}&per_page=100`,
    );
    if (
      runs.workflow_runs.some(
        (r) =>
          r.head_repository?.id === run.head_repository.id &&
          r.head_branch === run.head_branch &&
          (r.id > run.id ||
            (r.id === run.id && r.run_attempt > run.run_attempt)),
      )
    )
      continue;
    const current = await request(`/pulls/${pr.number}`);
    if (current.state !== 'open' || current.head.sha !== run.head_sha) continue;
    if (
      !(await request(
        `/labels/${encodeURIComponent(label)}`,
        'GET',
        undefined,
        [404],
      ))
    ) {
      await request(
        '/labels',
        'POST',
        { name: label, color: ok ? '16794B' : 'B42318' },
        [422],
      );
    }
    await request(`${issue}/labels`, 'POST', { labels: [label] });
    await request(
      `${issue}/labels/${encodeURIComponent(opposite)}`,
      'DELETE',
      undefined,
      [404],
    );
    if (previous)
      await request(`/issues/comments/${previous.id}`, 'PATCH', { body });
    else await request(`${issue}/comments`, 'POST', { body });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await publish(
    JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
      .workflow_run,
  );
}
