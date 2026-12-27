import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('Mantém versões diretas exatas e sincronizadas com o lockfile', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  for (const group of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
  ]) {
    assert.deepEqual(packages[''][group], manifest[group]);
    for (const [name, version] of Object.entries(manifest[group] ?? {})) {
      assert.match(version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/, name);
      assert.equal(packages[`node_modules/${name}`].version, version, name);
    }
  }
});
