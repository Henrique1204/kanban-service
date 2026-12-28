import { AppError } from '@core/errors/AppError';
import type { Pool } from 'pg';

export class BoardRepository {
  private readonly pool?: Pick<Pool, 'query'>;
  constructor(pool?: Pick<Pool, 'query'>) {
    this.pool = pool;
  }

  private get db() {
    if (!this.pool) throw new AppError(502);
    return this.pool;
  }

  async create(name: string) {
    return (
      await this.db.query(
        'INSERT INTO public.boards (name) VALUES ($1) RETURNING id, name',
        [name],
      )
    ).rows[0];
  }

  async list() {
    return (
      await this.db.query(
        'SELECT id, name FROM public.boards WHERE deleted_at IS NULL ORDER BY created_at, id',
      )
    ).rows;
  }

  async find(id: string) {
    return (
      await this.db.query(
        `
        SELECT b.id, b.name, ARRAY(
          SELECT json_build_object(
            'id', c.id, 'name', c.name, 'position', c.position,
            'cards', ARRAY(
              SELECT json_build_object(
                'id', k.id, 'title', k.title, 'description', k.description,
                'position', k.position, 'createdAt', k.created_at,
                'dueDate', k.due_date, 'closedAt', k.closed_at
              )
              FROM public.cards k
              WHERE k.column_id = c.id AND k.deleted_at IS NULL
              ORDER BY k.position, k.id
            )
          )
          FROM public.columns c
          WHERE c.board_id = b.id AND c.deleted_at IS NULL
          ORDER BY c.position, c.id
        ) AS columns
        FROM public.boards b
        WHERE b.id = $1 AND b.deleted_at IS NULL`,
        [id],
      )
    ).rows[0];
  }

  async rename(id: string, name: string) {
    return (
      await this.db.query(
        'UPDATE public.boards SET name = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id, name',
        [id, name],
      )
    ).rows[0];
  }
}
