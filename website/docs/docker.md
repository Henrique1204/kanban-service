# Docker e ambientes

## Desenvolvimento integrado

O repositório pai coordena o frontend, a API e o banco. Na raiz do Kanban, após instalar Node.js 24, pnpm e Docker, use `pnpm setup:dev` no primeiro checkout. Esse comando também atualiza o submódulo para a branch remota. Preserve mudanças locais antes de atualizar o checkout.

```sh
pnpm dev
```

1. `../scripts/prepare-dev.mjs` gera dois segredos aleatórios com criação exclusiva. Executar novamente preserva as senhas que correspondem ao volume.
2. `../compose.dev.yaml` monta os segredos e inicia `postgres:17-alpine`. Apenas a rede interna de banco conecta PostgreSQL e API. Não há porta do banco publicada no host.
3. Depois do `pg_isready`, a API executa as migrations. Uma falha interrompe o comando antes do servidor HTTP.
4. O frontend espera o health check local da API. O Rsbuild encaminha `/api` para `http://api:3001`. A porta 3001 no host pertence ao frontend. A porta 3001 da API está na rede do Compose.
5. O modo watch sincroniza o código e reinicia o serviço quando necessário. Uma edição em migration já registrada fará o histórico recusar a mudança.

Se a inicialização parar, consulte na raiz do projeto pai:

```sh
docker compose -f compose.dev.yaml ps
docker compose -f compose.dev.yaml logs --tail 40 api
docker compose -f compose.dev.yaml exec postgres psql -U postgres -d kanban -c "TABLE schema_migrations"
```

Não compartilhe logs sem revisar dados sensíveis. Para encerrar e preservar o volume, use `docker compose -f compose.dev.yaml down`.

## Como a imagem é construída

`Dockerfile` começa com `node:24-bookworm-slim`. A etapa development instala todas as dependências com `npm ci`. A etapa build compila TypeScript. A etapa production instala apenas dependências de execução e recebe `dist` e os arquivos SQL. O BuildKit monta `.npmrc` só durante a instalação. `.dockerignore` exclui segredos locais e o site de documentação.

Na pasta da API, valide a imagem localmente com `docker build --target production -t kanban-service:local .`. A imagem executa como usuário node. O Compose da API usa sistema de arquivos somente leitura e remove capacidades adicionais.

## Adapte a outro host

Configure `KANBAN_API_IMAGE`, `DATABASE_URL` e os IPs de proxy autorizados. O banco de produção é externo. Execute o migrador da imagem com a configuração de conexão antes da nova versão. A API escuta internamente em 3001. `KANBAN_API_BIND` e `KANBAN_API_PORT` alteram a publicação no host. O padrão é loopback.

A verificação de produção abre uma conexão TCP porque `/api/health` é local. Se a operação exigir prova de disponibilidade do banco, defina uma verificação privada específica. O teste TCP sozinho não detecta falhas de consulta. Reavalie a margem de cinco segundos entre o [encerramento da API](./logs.md) e a parada do container.
