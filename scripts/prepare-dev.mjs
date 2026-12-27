import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

for (const file of ['.env.pg-admin', '.env.pg-app']) {
  try {
    writeFileSync(file, randomBytes(32).toString('hex'), {
      flag: 'wx',
      mode: 0o600,
    });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}
