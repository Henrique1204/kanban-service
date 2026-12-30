import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { ColumnSchema } from './ColumnSchema.ts';

const fields = 'id, board_id AS "boardId", name AS title, position';
const key = z.object({ id: ResourceIdSchema });

export class ColumnRepository {
  private readonly client: PoolClient;
  constructor(client: PoolClient) {
    this.client = client;
  }

  async lockBoard(id: string, byColumn = false) {
    const predicate = byColumn
      ? 'boards.id = (SELECT board_id FROM public.columns WHERE id = $1 AND deleted_at IS NULL)'
      : 'boards.id = $1';
    const result = await this.client.query(
      `SELECT boards.id FROM public.boards WHERE ${predicate} AND boards.deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    return z.array(key).max(1).parse(result.rows)[0]?.id;
  }

  async append(boardId: string, title: string) {
    const result = await this.client.query(
      `INSERT INTO public.columns(board_id,name,position)
 SELECT $1,$2,COALESCE(MAX(position),-1)+1 FROM public.columns WHERE board_id=$1
 RETURNING ${fields}`,
      [boardId, title],
    );
    return z.tuple([ColumnSchema]).parse(result.rows)[0];
  }

  async orderedIds(boardId: string) {
    const result = await this.client.query(
      'SELECT id FROM public.columns WHERE board_id=$1 ORDER BY position,id',
      [boardId],
    );
    return z
      .array(key)
      .parse(result.rows)
      .map((row) => row.id);
  }

  async reorder(boardId: string, ids: string[]) {
    const result = await this.client.query(
      `UPDATE public.columns SET position=ordered.slot-1
 FROM unnest($2::uuid[]) WITH ORDINALITY AS ordered(id,slot)
 WHERE columns.board_id=$1 AND columns.id=ordered.id AND columns.position<>ordered.slot-1
 RETURNING columns.id`,
      [boardId, ids],
    );
    z.array(key).max(ids.length).parse(result.rows);
  }

  async update(id: string, title?: string) {
    const result = await this.client.query(
      `UPDATE public.columns SET name=COALESCE($2,name) WHERE id=$1 AND deleted_at IS NULL RETURNING ${fields}`,
      [id, title],
    );
    return z.array(ColumnSchema).max(1).parse(result.rows).at(0);
  }

  async deactivate(id: string) {
    const result = await this.client.query(
      'UPDATE public.columns SET deleted_at=statement_timestamp() WHERE id=$1 AND deleted_at IS NULL RETURNING id',
      [id],
    );
    return z.array(key).max(1).parse(result.rows).at(0);
  }
}
