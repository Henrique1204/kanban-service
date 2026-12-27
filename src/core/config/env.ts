import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .refine((value) => {
      if (!URL.canParse(value)) return false;
      const url = new URL(value);
      return (
        ['postgres:', 'postgresql:'].includes(url.protocol) &&
        Boolean(url.hostname && url.username && url.password) &&
        /^\/[^/]+$/.test(url.pathname) &&
        !url.search &&
        !url.hash
      );
    })
    .optional(),
  TRUSTED_PROXY_IPS: z
    .string()
    .transform((value) => value.split(',').map((ip) => ip.trim()))
    .pipe(z.array(z.union([z.ipv4(), z.ipv6()])))
    .optional(),
  PORT: z
    .string()
    .regex(/^[0-9]+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(65535))
    .default(3001),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
});

function readLocalEnv(): Record<string, string | undefined> {
  try {
    return parseEnv(readFileSync('.env', 'utf8'));
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return {};
    throw new Error('Não foi possível ler o arquivo .env.');
  }
}

function loadEnv() {
  const local =
    process.argv.includes('--local-env') &&
    process.env.NODE_ENV !== 'production'
      ? readLocalEnv()
      : {};
  const dockerDev =
    process.env.KANBAN_DEV_DB === '1' && process.env.NODE_ENV !== 'production';
  const result = EnvSchema.safeParse({
    DATABASE_URL: dockerDev
      ? `postgresql://kanban:${readFileSync('/run/secrets/pg_app', 'utf8').trim()}@postgres:5432/kanban`
      : (process.env.DATABASE_URL ?? local.DATABASE_URL),
    TRUSTED_PROXY_IPS: process.env.TRUSTED_PROXY_IPS ?? local.TRUSTED_PROXY_IPS,
    PORT: process.env.PORT ?? local.PORT,
    NODE_ENV: process.env.NODE_ENV ?? local.NODE_ENV,
  });

  if (!result.success) {
    const fields = [...new Set(result.error.issues.map(({ path }) => path[0]))];
    throw new Error(`Configuração inválida: ${fields.join(', ')}.`);
  }

  return Object.freeze(result.data);
}

export const env = loadEnv();
