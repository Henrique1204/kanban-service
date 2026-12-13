import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 3001);

const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (request.method === 'GET' && pathname === '/api/health') {
    response.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  response.writeHead(404).end(JSON.stringify({ error: 'Not found' }));
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Kanban API listening on port ${port}`);
});
