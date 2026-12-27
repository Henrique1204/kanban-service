import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const markers = [
  [/^\.husky\/pre-commit$/, '#'],
  [/\.css$/, '/\\*'],
  [/\.(?:[cm]?[jt]sx?)$/, '//'],
  [/\.sql$/, '--'],
  [/(?:\.ya?ml|(?:^|\/)Dockerfile)$/, '#'],
];

export function withoutReviewNotes(path, text) {
  const prefix = markers.find(([pattern]) => pattern.test(path))?.[1];
  if (!prefix) return text;
  const note = new RegExp(
    `^[\\t ]*${prefix} @revisao: [^\\r\\n]*${path.endsWith('.css') ? ' \\*/' : ''}(?:\\r?\\n|$)`,
    'gm',
  );
  return text.replace(note, '');
}

function review(action, paths) {
  if (!['list', 'clean'].includes(action)) throw new Error('Use list ou clean');
  const selected = new Set(
    paths.map((path) =>
      relative(process.cwd(), resolve(path)).split(sep).join('/'),
    ),
  );
  const files = execFileSync(
    'git',
    ['ls-files', '-co', '--exclude-standard', '-z'],
    { encoding: 'utf8' },
  );
  let changed = 0;
  for (const path of files.split('\0')) {
    if (!path || (selected.size && !selected.has(path))) continue;
    if (!markers.some(([pattern]) => pattern.test(path))) continue;
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;
    const text = readFileSync(path, 'utf8');
    const clean = withoutReviewNotes(path, text);
    if (text === clean) continue;
    console.log(path);
    if (action === 'clean') writeFileSync(path, clean);
    changed++;
  }
  console.log(`${changed} arquivo(s) com notas de revisão.`);
}

if (import.meta.main) review(process.argv[2], process.argv.slice(3));
