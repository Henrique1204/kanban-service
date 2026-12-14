# Kanban Service

Serviço HTTP do Kanban. A base expõe `GET /api/health` para verificar a disponibilidade.

Com Node.js 24, execute `npm ci` para instalar as dependências e `npm start`
para iniciar o serviço localmente na porta 3001. A variável `PORT` permite
alterar a porta fora do Docker Compose.

## Deploy

O pipeline deste repositório constrói e publica a imagem a partir do
`Dockerfile`. No servidor, defina `KANBAN_API_IMAGE` com a imagem publicada e
execute `docker compose up -d --wait`.

Por padrão, o serviço publica `127.0.0.1:3001` para receber conexões de um
proxy no próprio host. Configure `KANBAN_API_BIND` e `KANBAN_API_PORT` se
precisar usar outro endereço ou outra porta. O frontend recebe a URL do
serviço por configuração e acessa somente a interface HTTP da API.
