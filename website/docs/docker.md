# Docker e ambientes

## Desenvolver somente a API

Com Node.js 24 e Docker Compose com suporte a watch e sincronização inicial, abra a pasta do serviço. O frontend e o repositório pai são dispensáveis.

```sh
pnpm run setup:dev
pnpm run dev
```

O setup executa `pnpm install --frozen-lockfile`, cria os segredos ausentes e usa um contêiner temporário para migrar o PostgreSQL. O banco permanece ligado. Nos próximos dias, use apenas `pnpm run dev`. O Docker reaproveita as camadas de build válidas e o Compose sincroniza os fontes. O processo Node roda `pnpm run dev:local` dentro do contêiner. A API só começa a atender depois das migrations.

Confira [health](http://127.0.0.1:3001/api/health) e [Swagger](http://127.0.0.1:3001/api/docs/). A porta da API é publicada apenas em loopback. Para parar, execute `pnpm run down`. Preserve `.env.pg-admin` e `.env.pg-app` da pasta do serviço junto ao volume `kanban-service-dev_pg_data`. Os arquivos são ignorados pelo Git e pela imagem.

Para trabalhar sem Docker, use `pnpm install --frozen-lockfile` e `pnpm run dev:local`. Para migrar um banco externo de desenvolvimento, confira a `DATABASE_URL` do processo ou do `.env` antes de rodar `pnpm run setup:local`. O Node no host não acessa o PostgreSQL privado do Compose.

## Desenvolvimento integrado

O Compose do pai inclui `kanban-service/compose.dev.yaml`. O complemento `../compose.backend.yaml` remove a porta pública da API com `!reset` e preserva os caminhos dos segredos na raiz do pai. O volume `kanban-dev_pg_data` é independente do banco do serviço. Isso permite experimentar migrations sem alterar os dados usados pelo frontend.

Ambos os modos usam a porta 3001 por padrão. Para executá-los juntos, defina `$env:KANBAN_API_DEV_PORT = '3002'` no PowerShell do serviço antes de iniciar a API independente. O frontend continuará em 3001, conectado à sua própria instância da API.

O repositório pai coordena o frontend, a API e o banco. Na raiz do Kanban, com Node.js 24, pnpm e Docker ativo, use `pnpm setup:dev` no primeiro checkout. Esse comando também atualiza o submódulo para a branch remota. Preserve mudanças locais antes de atualizar o checkout. O setup prepara os segredos, sobe o PostgreSQL e executa as migrations em um contêiner temporário. O comando `pnpm dev` repete a verificação para aplicar mudanças posteriores.

```sh
pnpm dev
```

1. `../scripts/prepare-dev.mjs` reutiliza o gerador da API no diretório do pai. Executar novamente preserva as senhas que correspondem ao volume.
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

Não compartilhe logs sem revisar dados sensíveis. Para encerrar e preservar o volume, use `pnpm down` na raiz do pai.

## Como a imagem é construída

`Dockerfile` começa com `node:24-bookworm-slim`. A etapa development instala todas as dependências com `pnpm install --frozen-lockfile`. A etapa build compila TypeScript.

O estágio `runtime` usa Node 24 em Alpine 3.25 com digest fixado. A etapa `prod-deps` deriva desse estágio e instala apenas dependências de execução com `pnpm install --frozen-lockfile --prod`. A etapa `production` deriva de `runtime` sem herdar o cache do Corepack, remove npm, Yarn e Corepack do ambiente de execução e recebe `node_modules`, `package.json`, `dist` e os arquivos SQL. Veja a [comparação das imagens](./trivy.md#comparacao-docker). Cada etapa de instalação copia a política do pnpm e o lockfile junto do manifesto. `.dockerignore` exclui segredos locais e o site de documentação.

### Por que separar as bases?

Mantivemos Debian para desenvolvimento e compilação. A imagem de produção usa Alpine para reduzir os componentes distribuídos. O Alpine usa [musl em vez de glibc](https://github.com/nodejs/docker-node#nodealpine). Por isso, copiamos o JavaScript compilado do Debian e instalamos as dependências de produção no Alpine. Ao incluir módulos nativos, valide o suporte a musl e exercite o módulo na imagem final.

O estágio `runtime` fixa `busybox`, `busybox-binsh` e `ssl_client` em `1.38.0-r13` para corrigir a CVE-2026-124747. Se essa revisão sair do repositório Alpine, o build falhará. Antes de atualizar os pacotes ou o digest, confira a origem e os sete dias de publicação, execute `pnpm run security` e valide migrations e conexão TLS em banco descartável. O Trivy 0.77.0 não reconheceu a data de fim de suporte do Alpine 3.25. Consulte o [calendário oficial](https://alpinelinux.org/releases/).

Na pasta da API, valide a imagem localmente com `docker build --target production -t kanban-service:local .`. A imagem executa como usuário node. O Compose da API usa sistema de arquivos somente leitura e remove capacidades adicionais.

## Adapte a outro host

Configure `KANBAN_API_IMAGE`, `DATABASE_URL` e os IPs de proxy autorizados. O banco de produção é externo. O GitHub Actions valida a imagem e a publicação é manual. Com a imagem disponível e as variáveis configuradas, execute `docker compose run --rm api node dist/database/migrate.js`. Só depois do sucesso execute `docker compose up -d --wait`. A API escuta internamente em 3001. `KANBAN_API_BIND` e `KANBAN_API_PORT` alteram a publicação no host. O padrão é loopback.

A verificação de produção abre uma conexão TCP porque `/api/health` é local. Se a operação exigir prova de disponibilidade do banco, defina uma verificação privada específica. O teste TCP sozinho não detecta falhas de consulta. Reavalie a margem de cinco segundos entre o [encerramento da API](./logs.md) e a parada do container.
