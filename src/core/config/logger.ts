import { type DestinationStream, pino } from 'pino';

export function createLogger(pretty = false, destination?: DestinationStream) {
  return pino(
    {
      base: { service: 'kanban-service' },
      redact: {
        paths: [
          'DATABASE_URL',
          '*.DATABASE_URL',
          'connectionString',
          '*.connectionString',
          'authorization',
          'cookie',
          'password',
          'token',
          'headers',
          'body',
          'env',
          '*.authorization',
          '*.cookie',
          '*.password',
          '*.token',
          '*.headers',
          '*.body',
          '*.env',
        ],
        remove: true,
      },
      transport: pretty ? { target: 'pino-pretty' } : undefined,
    },
    destination,
  );
}
