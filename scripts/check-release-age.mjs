import { readFileSync } from 'node:fs';

import { parse, parseAllDocuments } from 'yaml';

const locks = parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8')).map(
  (doc) => {
    if (doc.errors.length) throw doc.errors[0];
    return doc.toJS();
  },
);
const lock = locks.at(-1);
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const config = parse(readFileSync('pnpm-workspace.yaml', 'utf8'));
const days = config.minimumReleaseAge / 1440;
if (
  days !== 7 ||
  config.saveExact !== true ||
  config.minimumReleaseAgeExclude?.length
) {
  throw new Error(
    'Verifique minimumReleaseAge e saveExact em pnpm-workspace.yaml',
  );
}
const direct = lock.importers['.'];
for (const group of [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
]) {
  for (const [name, version] of Object.entries(manifest[group] ?? {})) {
    const entry = direct[group]?.[name];
    if (
      !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version) ||
      version !== entry?.specifier ||
      version !== entry.version.split('(')[0]
    ) {
      throw new Error(`Versão inexata ou divergente de ${name}`);
    }
  }
}

const packages = new Map();
for (const [key, entry] of locks.flatMap((section) =>
  Object.entries(section.packages),
)) {
  const separator = key.lastIndexOf('@');
  const name = key.slice(0, separator);
  const version = key.slice(separator + 1);
  if (
    separator < 1 ||
    !entry.resolution.integrity ||
    entry.resolution.tarball
  ) {
    throw new Error(`Confirme manualmente a origem e a data de ${key}`);
  }
  if (!packages.has(name)) packages.set(name, new Set());
  packages.get(name).add(version);
}

const queue = packages.entries();
const cutoff = Date.now() - days * 86400000;
async function check() {
  for (const [name, versions] of queue) {
    try {
      const response = await fetch(
        `https://registry.npmjs.org/${encodeURIComponent(name)}`,
        {
          signal: AbortSignal.timeout(30000),
        },
      );
      if (!response.ok) throw new Error();
      const { time } = await response.json();
      for (const version of versions) {
        const published = Date.parse(time?.[version]);
        if (!Number.isFinite(published) || published > cutoff) {
          console.error(name, version, time?.[version] ?? 'data desconhecida');
          process.exitCode = 1;
        }
      }
    } catch {
      console.error('Falha ao consultar publicação de', name);
      process.exitCode = 1;
    }
  }
}
await Promise.all(Array.from({ length: 5 }, check));
console.log(`Verificação de idade de ${packages.size} pacotes concluída.`);
