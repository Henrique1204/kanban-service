import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { CardSchema, type CreateCard, type UpdateCard } from './CardSchema.ts';

const key = z.object({ id: ResourceIdSchema });
const fields = `id,column_id AS "columnId",title,description,position,
 to_json(created_at) AS "createdAt",to_json(due_date) AS "dueDate",to_json(closed_at) AS "closedAt"`;

export class CardRepository {
  private readonly client: PoolClient;
  constructor(client: PoolClient) {
    this.client = client;
  }

  async lockBoardForCard(id: string) {
    const result = await this.client.query(
      `SELECT boards.id FROM public.boards
 JOIN public.columns ON columns.board_id=boards.id
 JOIN public.cards ON cards.column_id=columns.id
 WHERE cards.id=$1 AND cards.deleted_at IS NULL AND columns.deleted_at IS NULL AND boards.deleted_at IS NULL
 FOR UPDATE OF boards`,
      [id],
    );
    return z.array(key).max(1).parse(result.rows).at(0)?.id;
  }

  async currentColumn(id: string, boardId: string) {
    const result = await this.client.query(
      `SELECT columns.id FROM public.columns JOIN public.cards ON cards.column_id=columns.id
 WHERE cards.id=$1 AND columns.board_id=$2 AND cards.deleted_at IS NULL AND columns.deleted_at IS NULL`,
      [id, boardId],
    );
    return z.array(key).max(1).parse(result.rows).at(0)?.id;
  }

  async activeColumn(id: string, boardId: string) {
    const result = await this.client.query(
      'SELECT id FROM public.columns WHERE id=$1 AND board_id=$2 AND deleted_at IS NULL',
      [id, boardId],
    );
    return z.array(key).max(1).parse(result.rows).at(0);
  }

  async append(input: CreateCard) {
    const result = await this.client.query(
      `INSERT INTO public.cards(column_id,title,description,due_date,position)
 SELECT $1,$2,$3,$4,COALESCE(MAX(position),-1)+1 FROM public.cards WHERE column_id=$1
 RETURNING ${fields}`,
      [input.columnId, input.title, input.description, input.dueDate],
    );
    return z.tuple([CardSchema]).parse(result.rows)[0];
  }

  async orderedIds(columnId: string) {
    const result = await this.client.query(
      'SELECT id FROM public.cards WHERE column_id=$1 ORDER BY position,id',
      [columnId],
    );
    return z
      .array(key)
      .parse(result.rows)
      .map((row) => row.id);
  }

  async reorder(columnId: string, ids: string[]) {
    const result = await this.client.query(
      `UPDATE public.cards SET position=ordered.slot-1
 FROM unnest($2::uuid[]) WITH ORDINALITY AS ordered(id,slot)
 WHERE cards.column_id=$1 AND cards.id=ordered.id AND cards.position<>ordered.slot-1 RETURNING cards.id`,
      [columnId, ids],
    );
    z.array(key).max(ids.length).parse(result.rows);
  }

  async update(id: string, input: UpdateCard) {
    const result = await this.client.query(
      `UPDATE public.cards SET
 title=COALESCE($2,title), column_id=COALESCE($3,column_id),position=COALESCE($4,position),
 description=CASE WHEN $5 THEN $6 ELSE description END,
 due_date=CASE WHEN $7 THEN $8::date ELSE due_date END,
 closed_at=CASE WHEN $9 THEN $10::timestamptz ELSE closed_at END
 WHERE id=$1 AND deleted_at IS NULL RETURNING ${fields}`,
      [
        id,
        input.title,
        input.columnId,
        input.position,
        input.description !== undefined,
        input.description,
        input.dueDate !== undefined,
        input.dueDate,
        input.closedAt !== undefined,
        input.closedAt,
      ],
    );
    return z.tuple([CardSchema]).parse(result.rows)[0];
  }
}
