import { AppError } from '@core/errors/AppError';
import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { success } from '@core/http/responses';
import { CreateBoardSchema } from '@modules/boards/BoardSchema';
import { z } from 'zod';

const json = (name: string, example: object) => ({
  'application/json': {
    schema: { $ref: `#/components/schemas/${name}` },
    example,
  },
});

export function createOpenApi() {
  const board = z.object({ id: ResourceIdSchema, name: z.string() });
  const card = z.object({
    id: ResourceIdSchema,
    title: z.string(),
    description: z.string().nullable(),
    position: z.int().nonnegative(),
    createdAt: z.iso.datetime({ offset: true }),
    dueDate: z.iso.date().nullable(),
    closedAt: z.iso.datetime({ offset: true }).nullable(),
  });
  const column = z.object({
    id: ResourceIdSchema,
    name: z.string(),
    position: z.int().nonnegative(),
    cards: z.array(card),
  });
  const result = (data: z.ZodType) => ({
    description: 'Sucesso',
    content: {
      'application/json': { schema: z.toJSONSchema(z.object({ data })) },
    },
  });
  const requestBody = {
    required: true,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/CreateBoard' },
      },
    },
  };
  const failures = {
    429: { $ref: '#/components/responses/TooManyRequests' },
    500: { $ref: '#/components/responses/InternalError' },
    502: { description: 'Banco indisponível' },
  };
  const invalid = {
    400: {
      description: 'Entrada inválida',
      content: {
        'application/json': {
          schema: {
            oneOf: [
              { $ref: '#/components/schemas/Error' },
              { $ref: '#/components/schemas/ValidationError' },
            ],
          },
        },
      },
    },
  };
  const byId = {
    ...failures,
    ...invalid,
    404: { description: 'Quadro não encontrado' },
  };
  const error = z.object({ message: z.string(), code: z.string() });
  const errorExample = ({ message, code }: AppError) => ({
    error: { message, code },
  });
  return {
    openapi: '3.1.0',
    info: {
      title: 'Kanban API',
      version: '0.1.0',
      description: 'Documentação local. Operações de quadros sem autenticação.',
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Verifica a disponibilidade da API local',
          operationId: 'getHealth',
          description: 'Exemplo de requisição: GET /api/health',
          responses: {
            200: {
              description: 'API disponível',
              content: json('Health', success({ status: 'ok' })),
            },
            500: { $ref: '#/components/responses/InternalError' },
          },
        },
      },
      '/api/v1/boards': {
        get: {
          summary: 'Lista quadros ativos',
          responses: { 200: result(z.array(board)), ...failures },
        },
        post: {
          summary: 'Cria um quadro',
          requestBody,
          responses: { 201: result(board), ...invalid, ...failures },
        },
      },
      '/api/v1/boards/{id}': {
        parameters: [
          {
            in: 'path',
            name: 'id',
            required: true,
            schema: { $ref: '#/components/schemas/ResourceId' },
          },
        ],
        get: {
          summary: 'Consulta colunas e cartões por posição e ID',
          responses: {
            200: result(board.extend({ columns: z.array(column) })),
            ...byId,
          },
        },
        patch: {
          summary: 'Altera o nome',
          requestBody,
          responses: { 200: result(board), ...byId },
        },
      },
    },
    components: {
      schemas: {
        ResourceId: {
          ...z.toJSONSchema(ResourceIdSchema),
          description: 'UUID v4 gerado pelo PostgreSQL na criação do recurso.',
        },
        AuditTimestamps: z.toJSONSchema(
          z.object({
            createdAt: z.iso.datetime({ precision: 3 }),
            updatedAt: z.iso.datetime({ precision: 3 }),
            deletedAt: z.iso.datetime({ precision: 3 }).nullable().optional(),
          }),
        ),
        Health: z.toJSONSchema(
          z.object({ data: z.object({ status: z.literal('ok') }) }),
        ),
        PaginatedList: z.toJSONSchema(
          z.object({
            data: z.array(z.unknown()),
            pagination: z.object({
              page: z.int().positive(),
              limit: z.int().positive(),
              total: z.int().nonnegative(),
            }),
          }),
        ),
        CreateBoard: {
          ...z.toJSONSchema(CreateBoardSchema, { io: 'input' }),
          description:
            'Entrada para criação de quadro. Espaços nas extremidades são removidos.',
          examples: [{ name: 'Planejamento' }],
        },
        Error: z.toJSONSchema(z.object({ error })),
        ValidationError: z.toJSONSchema(
          z.object({
            error: error.extend({
              issues: z.array(
                z.object({
                  path: z.array(z.union([z.string(), z.number()])),
                  message: z.string(),
                }),
              ),
            }),
          }),
        ),
      },
      responses: {
        InvalidInput: {
          description: '400 — Dados inválidos',
          content: json('ValidationError', {
            error: {
              message: 'Dados inválidos.',
              code: 'VALIDATION_ERROR',
              issues: [
                { path: ['name'], message: 'O nome do quadro é obrigatório.' },
              ],
            },
          }),
        },
        NotFound: {
          description: '404 — Rota inexistente',
          content: json('Error', errorExample(new AppError(404, 'Not found'))),
        },
        TooManyRequests: {
          description: '429 — Limite de requisições excedido',
          headers: {
            'Retry-After': {
              description: 'Espera em segundos',
              schema: { type: 'integer' },
            },
          },
          content: json('Error', errorExample(new AppError(429))),
        },
        InternalError: {
          description: '500 — Erro interno',
          content: json('Error', errorExample(new AppError(500))),
        },
      },
    },
  };
}
