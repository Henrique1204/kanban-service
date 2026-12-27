import type { Pool, PoolClient } from 'pg';

export async function withTransaction<T>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let discard = true;
  try {
    await client.query('BEGIN');
    try {
      const result = await operation(client);
      const commit = await client.query('COMMIT');
      if (commit.command === 'ROLLBACK') {
        throw new Error('O PostgreSQL abortou a transação');
      }
      discard = false;
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
        discard = false;
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          'Falha na transação e no rollback',
          { cause: error },
        );
      }
      throw error;
    }
  } finally {
    client.release(discard);
  }
}
