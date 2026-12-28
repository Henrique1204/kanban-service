import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { summarize, validateIgnores } from './trivy-policy.mjs';

const scanner =
  'aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36';
const base = [
  'run',
  '--rm',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '-v',
  'kanban-trivy-cache:/cache',
];
const mode = process.argv[2];

function docker(args) {
  const result = spawnSync('docker', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 128 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw new Error(`Falha em docker ${args[0]}`);
  return result.stdout.trim();
}

function scan(target, mounts, options, filtered) {
  const args = [
    ...base,
    '--network=none',
    '--read-only',
    '--tmpfs',
    '/tmp',
    ...mounts,
  ];
  if (filtered)
    args.push('-v', `${process.cwd()}/.trivyignore.yaml:/policy.yaml:ro`);
  const json = docker([
    ...args,
    scanner,
    target,
    '--cache-dir',
    '/cache',
    '--offline-scan',
    '--skip-db-update',
    '--skip-check-update',
    '--skip-version-check',
    '--no-progress',
    '--format',
    'json',
    filtered ? '--ignorefile=/policy.yaml' : '--ignorefile=',
    ...options,
  ]);
  const { findings, blocked } = summarize(JSON.parse(json));
  console.log(
    target,
    filtered ? 'com exceções' : 'sem exceções',
    findings.length,
    'achados',
  );
  console.log(
    'Por severidade',
    Object.entries(Object.groupBy(findings, (row) => row[0]))
      .map(([severity, rows]) => `${severity}=${rows.length}`)
      .join(' '),
  );
  for (const row of findings) console.log(row.filter(Boolean).join(' '));
  return blocked;
}

function inspect(target, mounts, options, exceptions) {
  const blocked = scan(target, mounts, options, false);
  return exceptions ? scan(target, mounts, options, true) : blocked;
}

function inspectImage(exceptions) {
  const directory = mkdtempSync(join(tmpdir(), 'kanban-trivy-'));
  try {
    const iid = join(directory, 'image.id');
    docker([
      'build',
      '--quiet',
      '--target',
      'production',
      '--iidfile',
      iid,
      '.',
    ]);
    const id = readFileSync(iid, 'utf8').trim();
    console.log('Imagem da API', id);
    const archive = join(directory, 'api.tar');
    docker(['image', 'save', '--output', archive, id]);
    if (process.platform === 'linux') chmodSync(archive, 0o644);
    return inspect(
      'image',
      ['-v', `${archive}:/api.tar:ro`],
      ['--scanners', 'vuln,secret', '--input', '/api.tar'],
      exceptions,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

try {
  if (!['all', 'fs', 'image'].includes(mode))
    throw new Error('Escolha all, fs ou image');
  const exceptions = validateIgnores(
    JSON.parse(readFileSync('.trivyignore.yaml', 'utf8')),
  );
  docker([
    ...base,
    scanner,
    'image',
    '--cache-dir',
    '/cache',
    '--download-db-only',
    '--no-progress',
  ]);
  if (mode !== 'image') {
    // Atualiza as regras em diretório vazio antes de montar o código sem rede.
    docker([
      ...base,
      scanner,
      'fs',
      '--scanners',
      'misconfig',
      '--cache-dir',
      '/cache',
      '--quiet',
      '--skip-version-check',
      '/tmp',
    ]);
  }
  const fsBlocked =
    mode !== 'image' &&
    inspect(
      'fs',
      ['-v', `${process.cwd()}:/project:ro`],
      [
        '--scanners',
        'vuln,misconfig,secret',
        '--include-dev-deps',
        '--skip-dirs',
        '/project/node_modules',
        '--skip-dirs',
        '/project/website/node_modules',
        '--skip-dirs',
        '/project/website/.docusaurus',
        '--skip-dirs',
        '/project/website/build',
        '--skip-dirs',
        '/project/dist',
        '--skip-dirs',
        '/project/.git',
        '/project',
      ],
      exceptions,
    );
  const imageBlocked = mode !== 'fs' && inspectImage(exceptions);
  process.exitCode = fsBlocked || imageBlocked ? 1 : 0;
} catch (error) {
  console.error(
    'Verificação incompleta.',
    error instanceof SyntaxError ? 'JSON inválido.' : error.message,
  );
  process.exitCode = 2;
}
