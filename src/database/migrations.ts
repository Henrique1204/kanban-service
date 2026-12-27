import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { withTransaction } from './withTransaction.ts';

export async function migrate(pool: Pool, directory = 'database/migrations') {
  const files = (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  return withTransaction(pool, async (client) => {
    const applied: string[] = [];
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('kanban:migrations'))",
    );
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const history = await client.query<{ filename: string; checksum: string }>(
      'SELECT filename, checksum FROM public.schema_migrations ORDER BY filename COLLATE "C"',
    );
    if (history.rows.length > files.length)
      throw new Error('Histórico de migrations incompleto');
    for (const [index, filename] of files.entries()) {
      const sql = (
        await readFile(join(directory, filename), 'utf8')
      ).replaceAll('\r\n', '\n');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = history.rows[index];
      if (previous) {
        if (previous.filename !== filename || previous.checksum !== checksum) {
          throw new Error('Migration aplicada foi alterada');
        }
        continue;
      }
      await client.query(sql);
      await client.query(
        'INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2)',
        [filename, checksum],
      );
      applied.push(filename);
    }
    return applied;
  });
}
