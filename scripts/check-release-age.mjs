import { readFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const config = readFileSync('.npmrc', 'utf8');
const days = Number(config.match(/^min-release-age=(\d+)\s*$/m)?.[1]);
if (days !== 7 || !/^save-exact=true\s*$/m.test(config)) {
  throw new Error('Verifique min-release-age e save-exact em .npmrc');
}
for (const group of [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
]) {
  for (const [name, version] of Object.entries(manifest[group] ?? {})) {
    if (
      version !== lock.packages[''][group]?.[name] ||
      version !== lock.packages[`node_modules/${name}`]?.version
    ) {
      throw new Error(`Versão inexata ou divergente de ${name}`);
    }
  }
}

const packages = new Map();
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path) continue;
  const name = entry.name ?? path.split('node_modules/').at(-1);
  if (!entry.resolved?.startsWith('https://registry.npmjs.org/')) {
    throw new Error(`Confirme manualmente a origem e a data de ${name}`);
  }
  if (!packages.has(name)) packages.set(name, new Set());
  packages.get(name).add(entry.version);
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
