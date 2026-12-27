import { createServer } from 'node:http';
import { createLogger } from '@core/config/logger';
import { registerShutdown } from '@core/shutdown';

const scenario = process.argv[2];
const logger = createLogger();
const server = createServer((_request, response) => {
  response.write('start');
  // O Windows não entrega SIGTERM ao processo filho como no Linux.
  process.emit('SIGTERM', 'SIGTERM');
  process.emit('SIGINT', 'SIGINT');
  logger.info({ listening: server.listening }, 'listener');
  if (scenario !== 'timeout') {
    setTimeout(() => response.end('finish'), 25);
  }
});

registerShutdown(server, logger, {
  timeoutMs: scenario === 'timeout' ? 200 : 3000,
  async closeResources() {
    logger.info('cleanup');
    if (scenario === 'failure') throw new Error('fake-secret');
  },
});

server.listen(0, '127.0.0.1', () => {
  process.send(server.address().port);
  process.disconnect();
});
