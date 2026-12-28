import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseAllDocuments } from 'yaml';

test('Mantém versões diretas exatas e sincronizadas com o lockfile', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  const documents = parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8'));
  for (const doc of documents) assert.deepEqual(doc.errors, []);
  const { importers, packages } = documents.at(-1).toJS();
  const direct = importers['.'];
  for (const group of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
  ]) {
    assert.deepEqual(
      Object.keys(direct[group] ?? {}).sort(),
      Object.keys(manifest[group] ?? {}).sort(),
    );
    for (const [name, version] of Object.entries(manifest[group] ?? {})) {
      assert.match(version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/, name);
      const entry = direct[group][name];
      assert.equal(entry.specifier, version, name);
      assert.equal(entry.version.split('(')[0], version, name);
      assert.ok(packages[`${name}@${version}`], name);
    }
  }
});
