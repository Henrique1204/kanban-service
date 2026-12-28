import { AppError } from '@core/errors/AppError';
import type { Pool } from 'pg';

import { z } from 'zod';
import { BoardDetailsSchema, BoardSchema } from './BoardSchema.ts';

const created = z.tuple([BoardSchema]);
const listed = z.array(BoardSchema);
const found = z.array(BoardDetailsSchema).max(1);
const renamed = z.array(BoardSchema).max(1);

export class BoardRepository {
  private readonly pool?: Pick<Pool, 'query'>;
  constructor(pool?: Pick<Pool, 'query'>) {
    this.pool = pool;
  }

  private async query<T>(
    schema: z.ZodType<T>,
    sql: string,
    values: string[] = [],
  ): Promise<T> {
    if (!this.pool) throw new AppError(502);
    const result = await this.pool.query(sql, values).catch(() => {
      throw new AppError(502);
    });
    const parsed = schema.safeParse(result?.rows);
    if (!parsed.success) throw new AppError(502);
    return parsed.data;
  }

  async create(name: string) {
    const [board] = await this.query(
      created,
      'INSERT INTO public.boards (name) VALUES ($1) RETURNING id, name',
      [name],
    );
    return board;
  }

  list() {
    return this.query(
      listed,
      'SELECT id, name FROM public.boards WHERE deleted_at IS NULL ORDER BY created_at, id',
    );
  }

  async find(
    id: string,
  ): Promise<z.infer<typeof BoardDetailsSchema> | undefined> {
    const [board] = await this.query(
      found,
      `
        SELECT boards.id, boards.name, ARRAY(
          SELECT json_build_object(
            'id', columns.id, 'name', columns.name, 'position', columns.position,
            'cards', ARRAY(
              SELECT json_build_object(
                'id', cards.id, 'title', cards.title, 'description', cards.description,
                'position', cards.position, 'createdAt', cards.created_at,
                'dueDate', cards.due_date, 'closedAt', cards.closed_at
              )
              FROM public.cards
              WHERE cards.column_id = columns.id AND cards.deleted_at IS NULL
              ORDER BY cards.position, cards.id
            )
          )
          FROM public.columns
          WHERE columns.board_id = boards.id AND columns.deleted_at IS NULL
          ORDER BY columns.position, columns.id
        ) AS columns
        FROM public.boards
        WHERE boards.id = $1 AND boards.deleted_at IS NULL`,
      [id],
    );
    return board;
  }

  async rename(
    id: string,
    name: string,
  ): Promise<z.infer<typeof BoardSchema> | undefined> {
    const [board] = await this.query(
      renamed,
      'UPDATE public.boards SET name = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id, name',
      [id, name],
    );
    return board;
  }
}
