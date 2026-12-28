import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const extra = {
  'tests/database.test.mjs': ['src/server.ts'],
  'tests/env.test.mjs': ['src/core/config/env.ts'],
  'tests/shutdown.test.mjs': ['tests/fixtures/shutdown.mjs'],
  'tests/timestamps.test.mjs': ['database/migrations/002_audit_timestamps.sql'],
  'tests/migrations.test.mjs': ['src/database/migrate.ts'],
};

export function relatedTests(root, changes) {
  const changed = new Set(changes);
  const tests = readdirSync(join(root, 'tests'))
    .filter((name) => name.endsWith('.test.mjs'))
    .map((name) => `tests/${name}`);
  if (
    changes.some((name) =>
      [
        'package.json',
        'pnpm-lock.yaml',
        'pnpm-workspace.yaml',
        '.npmrc',
        'tsconfig.json',
        '.husky/pre-commit',
        'scripts/related-tests.mjs',
      ].includes(name),
    )
  )
    return tests;

  const config = ts.readConfigFile(
    join(root, 'tsconfig.json'),
    ts.sys.readFile,
  );
  if (config.error)
    throw new Error('Não foi possível ler o tsconfig do índice.');
  const options = ts.convertCompilerOptionsFromJson(
    config.config.compilerOptions,
    root,
  );
  if (options.errors.length) throw new Error('Opções do TypeScript inválidas.');
  const cache = new Map();
  function dependencies(file) {
    if (cache.has(file)) return cache.get(file);
    const deps = [...(extra[file] ?? [])];
    const path = join(root, file);
    if (file.endsWith('.sql')) return deps;
    const source = readFileSync(path, 'utf8');
    for (const { fileName } of ts.preProcessFile(source, true, true)
      .importedFiles) {
      if (!fileName.startsWith('.') && !fileName.startsWith('@')) continue;
      const result = ts.resolveModuleName(
        fileName,
        path,
        options.options,
        ts.sys,
      );
      const resolved = result.resolvedModule;
      if (resolved?.isExternalLibraryImport) continue;
      if (!resolved) {
        deps.push(null);
        continue;
      }
      deps.push(relative(root, resolved.resolvedFileName).split(sep).join('/'));
    }
    cache.set(file, deps);
    return deps;
  }

  return tests.filter((test) => {
    const seen = new Set();
    function affected(file) {
      if (file === null || changed.has(file)) return true;
      if (seen.has(file)) return false;
      seen.add(file);
      return dependencies(file).some(affected);
    }
    return affected(test);
  });
}

if (import.meta.main) {
  const root = resolve(process.argv[2]);
  const files = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--no-renames', '-z'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean);
  const selected = relatedTests(root, files);
  if (!selected.length) {
    console.log('Nenhum teste relacionado aos arquivos preparados.');
  } else {
    console.log('Testes relacionados:', selected.join(', '));
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--test', ...selected],
      { cwd: root, stdio: 'inherit' },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
}
