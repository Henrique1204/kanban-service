# Kanban Service

API do Kanban em Node.js 24, TypeScript e Express 5. As migrations criam as tabelas do quadro e a paleta de etiquetas. Os quadros ainda não têm autenticação. Use apenas dados de teste.

Para começar, instale o pnpm 12.16.1 e escolha entre [desenvolvimento local](#desenvolvimento-local) e [execução da imagem de produção](#deploy).

## Guia técnico e revisão

Execute `pnpm run docs:setup` uma vez e `pnpm run docs:dev` para abrir o
[guia local](http://127.0.0.1:3100/). Use `pnpm run docs:build` para gerar o
site estático em `website/build`. Consulte também o
[registro de decisões](website/docs/decisoes.md).

A aba [Modelagem](http://127.0.0.1:3100/modelagem) mostra o primeiro quadro
e a proposta de acesso futuro. Os [diagramas Mermaid](website/docs/modelagem/modelo-de-dados.md)
são mantidos no Markdown pelo Codex. O SVG inicial é uma referência histórica.

O setup local instala o [Husky](website/docs/testes.md). Antes de cada
commit da API, o Git roda os testes alterados e relacionados ao índice.
O GitHub Actions roda a suíte completa com PostgreSQL e o Trivy em cada PR.
O [modelo de proteção](.github/rulesets/main-tests.json) exige somente `kanban-service-tests`.
Para exigir também `kanban-service-trivy`, edite a [regra da main](website/docs/testes.md#github-actions) no GitHub.
O [relatório do PR](.github/workflows/pr-report.yml) atualiza um comentário por
verificação, com o commit, o resultado e o link da execução. As labels são
`tests:ok` ou `tests:nok` e `trivy:ok` ou `trivy:nok`. O relatório passa a
funcionar quando o workflow estiver na branch padrão. As labels são informativas.
Consulte os [detalhes e permissões](website/docs/testes.md).

A skill
[`validar-testes`](.agents/skills/validar-testes/SKILL.md) exige autorização
humana antes de editar testes aprovados ou que falharam e nova aprovação
do diff antes do commit.

Use [`$retomada`](.agents/skills/retomada/SKILL.md) no Codex para resumir o
chat anterior mais recente deste repositório, conferir o objetivo inicial,
as mudanças de escopo e as pendências. A busca sempre exclui o chat atual
e outros repositórios, inclusive o projeto pai do Kanban.

A [skill de revisão](.agents/skills/comentar-para-revisao/SKILL.md) orienta
as entregas com notas temporárias. Liste os arquivos com `pnpm run review:list`.
Após aprovação integral, execute `pnpm run review:clean` antes de preparar o
commit. Para limpar somente um arquivo, use `pnpm run review:clean src/App.ts`.
A limpeza de comentários em testes exige autorização específica e nova aprovação do diff. A limpeza não altera o índice do Git. Confira o diff antes de adicioná-lo.

## Desenvolvimento local

`GET /api/health` e o Swagger ficam disponíveis com `pnpm run dev:local` em
`NODE_ENV=development`. O Compose executa esse mesmo script dentro da API
quando você usa `pnpm run dev`. Em produção, testes e com `pnpm run start`,
essas rotas retornam 404.

Com Node.js 24, pnpm 12.16.1 e Docker Compose com suporte a Watch, execute na raiz do serviço, sem o frontend:

```sh
pnpm run setup:dev
pnpm run dev
```

`pnpm run setup` é um atalho para `setup:dev`. O setup instala dependências,
prepara os segredos locais e aplica as migrations no PostgreSQL do Compose.
O comando `dev` inicia a API com recarga em http://127.0.0.1:3001.
Use `pnpm run down` para parar sem apagar os dados. No projeto pai, use
`pnpm setup:dev` e `pnpm dev` para trabalhar com o frontend e um banco
separado. Para rodar os dois ao mesmo tempo, defina `KANBAN_API_DEV_PORT=3002`
no serviço. Veja os [ambientes de desenvolvimento](website/docs/docker.md).

Sem Docker, use `pnpm install --frozen-lockfile` ou `pnpm run setup:local` para também migrar o banco
de desenvolvimento indicado por `DATABASE_URL`. Execute `pnpm run dev:local`
para iniciar o Node em watch na máquina. Execute `pnpm run test` para verificar o contrato HTTP e `pnpm run build`
para validar os tipos e compilar. Use `pnpm run start` após o build para iniciar
o serviço compilado na porta 3001. A variável `PORT` permite
alterar a porta fora do Docker Compose.

## Segurança das dependências

Use Node.js 24 e pnpm 12.16.1.
O `pnpm-workspace.yaml` exige sete dias para novas resoluções e salva versões exatas.
Mantenha credenciais fora desse arquivo versionado. O Docker o copia junto do manifesto. `pnpm run setup` executa `pnpm install --frozen-lockfile` e falha se o lockfile
for incompatível com o manifesto.

Antes de trocar uma versão, siga a skill
[gerenciar-vulnerabilidades](.agents/skills/gerenciar-vulnerabilidades/SKILL.md).
Execute `pnpm run security:age` para comparar as versões diretas com o lockfile
e conferir as datas de todas as versões resolvidas no registro público npm.
O comando requer rede e falha se não puder confirmar uma data. Use também
`pnpm audit` para verificar os avisos conhecidos.

Exceções de segurança exigem justificativa documentada e revalidação em
um mês de calendário. A skill detalha o tratamento dos ignores do Trivy.

### Imagem de produção

Desenvolvimento e compilação usam Debian Bookworm. A etapa `prod-deps` instala as dependências de execução no mesmo Alpine 3.25 usado em produção. O comando padrão da imagem inicia apenas o servidor com `node dist/server.js`. Execute as migrations separadamente antes de subir a API. npm, pnpm, Yarn e Corepack ficam fora do ambiente de execução. Consulte a [triagem das imagens](website/docs/trivy.md).

### Trivy local e no GitHub Actions

O workflow [Trivy](.github/workflows/trivy.yml) executa o check
`kanban-service-trivy` em pull requests, filas de merge, pushes na `main`,
manualmente e às segundas-feiras às 06h17 UTC. Para exigir o resultado
antes do merge, adicione o check às regras da branch após a primeira execução.

Com Docker em execução, rode `pnpm run security` na pasta da API para analisar
o projeto e reconstruir e verificar a imagem de produção. Para separar as
análises, use `pnpm run security:fs` ou `pnpm run security:image`.

O primeiro comando parcial examina o lockfile, incluindo dependências de
desenvolvimento, configurações e segredos. Ignora `.git`, `node_modules` e
`dist`. O segundo examina pacotes e segredos da imagem produzida pelo Dockerfile.
O Trivy usa uma imagem fixada por digest em `scripts/trivy.mjs`. A atualização
das bases usa o volume local `kanban-trivy-cache`. Os scans rodam sem rede,
com entradas somente para leitura e sem acesso ao socket Docker. A imagem
é exportada para um arquivo temporário removido ao final.

O código de saída 0 indica ausência de bloqueios, 1 indica achado HIGH,
CRITICAL ou segredo de qualquer severidade e 2 indica verificação incompleta.
Os alertas de menor severidade continuam visíveis. Evite publicar os logs.

Mantenha `.trivyignore.yaml` no subconjunto JSON de YAML, com `{}` quando
não houver exceções. Use as categorias `vulnerabilities`, `misconfigurations`
ou `secrets` com listas de entradas. Cada entrada precisa de `id`, escopo
específico em `paths` ou `purls` e `statement` iniciado pela data UTC da
revisão em YYYY-MM-DD, seguida da justificativa, evidência, risco residual,
mitigação e responsável. Use `YYYY-MM-DDT00:00:00Z` em `expired_at`, um mês
de calendário após a revisão. Exceções vencidas impedem a aprovação até nova triagem.
Com exceções válidas, a primeira leitura mostra todos os achados e a segunda
aplica o filtro. Revise manualmente a qualidade da justificativa.

## Qualidade de código

Execute os comandos na pasta da API. O Biome usa a configuração local
de `biome.json`, independente do frontend.

- `pnpm run check` aplica correções seguras de lint, organiza imports e formata.
- `pnpm run format` aplica somente a formatação.
- `pnpm exec biome ci` verifica o código sem alterar arquivos.

## Documentação interativa

Com `pnpm run dev` e `NODE_ENV=development`, abra
[Swagger UI](http://localhost:3001/api/docs/) ou o
[contrato OpenAPI 3.1](http://localhost:3001/api/docs/openapi.json).
Ajuste a porta se necessário. Use **Try it out** em `GET /api/health`.
Em `/api/v1/boards`, use GET para listar e POST com `{"name":"Planejamento"}` para criar. Em `/api/v1/boards/:id`, use GET para consultar colunas e cartões ordenados ou PATCH com o mesmo formato para renomear. As operações exigem PostgreSQL com as migrations aplicadas.
Os exemplos de erros reutilizáveis ficam em `components.responses` no JSON.

A interface, seus arquivos e o contrato ficam indisponíveis com `pnpm run start`,
em testes e em produção. A validação externa do Swagger UI fica desativada.

## Configuração local

Para personalizar `pnpm run dev:local`, copie `.env.example` para `.env` na raiz da
API. O Node.js lê o arquivo com `parseEnv` sem importar suas chaves para
`process.env`. Variáveis do processo têm prioridade. A API aceita
`PORT` (1 a 65535, padrão 3001) e `NODE_ENV` (development, test ou production,
padrão development), `TRUSTED_PROXY_IPS` e `DATABASE_URL` (opcionais).
Reinicie após alterar o arquivo.

## PostgreSQL

A API usa o driver `pg` diretamente. Enquanto não houver rotas persistentes,
ela também inicia sem banco. Para ativá-lo, configure `DATABASE_URL` no formato
`postgresql://usuario:senha@host:5432/kanban`. Codifique caracteres especiais
nas credenciais e não inclua parâmetros de consulta. Em produção, o cliente
exige TLS com certificado válido. Use um usuário com permissões mínimas.

No desenvolvimento sem Docker, use o arquivo local da API. O `pnpm dev`
do frontend provisiona PostgreSQL 17 na rede privada de desenvolvimento e
usa a senha montada em `/run/secrets/pg_app`. O Compose de produção continua
usando um banco externo informado por `DATABASE_URL`.

### Transações

Use `withTransaction` de `src/database/withTransaction.ts` quando várias
operações precisarem ser confirmadas juntas. Passe o mesmo `client` a todos
os repositórios envolvidos. O utilitário controla a transação e a liberação
da conexão. Propague os erros para que o lote seja revertido.

```ts
const board = await withTransaction(pool, async (client) => {
  const created = await boardRepository.create(client, input);
  await columnRepository.createMany(client, created.id, columns);
  return created;
});
```

### Migrations

Em um volume vazio, o PostgreSQL executa `database/init/001_setup.sql`
para criar o banco e o usuário da aplicação. A cada partida do container
da API em desenvolvimento, `pnpm run db:migrate` aplica os arquivos SQL
pendentes de `database/migrations` em ordem alfabética. A primeira migration
restringe a criação de objetos no schema público. Adicione novos arquivos
numerados a partir de `006`. Não edite arquivos já aplicados.
As migrations 003 a 005 criam as seis tabelas do primeiro quadro e carregam
a [paleta inicial de etiquetas](website/docs/migrations.md). Não há quadro de exemplo.

O executor usa um bloqueio transacional e registra nome, SHA-256 e data em
`public.schema_migrations`. Uma falha reverte o lote e impede a API de iniciar.
Use apenas instruções compatíveis com transações, sem BEGIN ou COMMIT próprios.
Para execução manual, forneça `DATABASE_URL` no ambiente e execute
`pnpm run db:migrate` na pasta da API ou `node dist/database/migrate.js` na
imagem de produção. O teste de migrations requer um banco vazio e descartável
em `TEST_MIGRATION_DATABASE_URL`, pois cria tabelas de teste.

O servidor verifica a conexão antes de abrir a porta HTTP e libera o pool
após concluir as requisições. Passe o pool aos repositórios pelo construtor
e use SQL parametrizado, como `pool.query('SELECT $1::text AS name', [name])`.
Defina `TEST_DATABASE_URL` para um banco de teste isolado ao executar `pnpm run test`
para incluir a consulta de integração. Os testes não usam o banco da aplicação.

## Limite de requisições

Cada processo aceita 100 requisições por minuto por IPv4 ou prefixo IPv6 /56.
Apenas o health check local fica fora da contagem. Ao exceder o limite, a API
responde 429 com `Retry-After`. Os contadores ficam em memória e reiniciam
com o processo. Réplicas independentes não compartilham a cota.

Por padrão, a API identifica o cliente pelo IP da conexão. Atrás de um proxy,
configure `TRUSTED_PROXY_IPS` no ambiente da API com os IPs exatos dos proxies
confiáveis, separados por vírgulas, conforme vistos pela API. Sem essa lista,
clientes do mesmo proxy compartilham o limite. O Nginx do frontend substitui
`X-Forwarded-For` pelo IP da conexão. Se houver outro proxy à frente dele,
configure a identificação do IP real nessa borda antes do deploy. Restrinja
o acesso direto à API aos proxies autorizados.

`pnpm run start` usa as variáveis do processo. Em produção, defina
`NODE_ENV=production`, como na imagem Docker. Mantenha segredos no gerenciador
do ambiente de execução. Nunca os inclua no exemplo, no frontend, em argumentos
de build ou nos logs. O Compose mantém a porta interna 3001.

## Segurança HTTP

O Helmet aplica cabeçalhos de segurança antes das rotas, inclusive nas respostas
de erro. Em produção, exponha a API por HTTPS. O cabeçalho HSTS vale para todo
o host público que serve `/api`, sem incluir subdomínios. Em desenvolvimento
e testes, a API omite HSTS para permitir o uso de HTTP local.

## Estrutura

Seguindo o [template](https://github.com/Henrique1204/nodejs-template),
`src/App.ts` configura o Express e `src/server.ts` abre a porta HTTP.

Cada domínio reúne suas rotas, controllers, serviços, repositórios e tipos
em `src/modules/<domínio>`. Crie os arquivos conforme a necessidade.
Em `src/modules/health`, por exemplo, `HealthRoutes.ts` encaminha a consulta
para `HealthController.ts`, que responde sem consultar o banco de dados.

Registre os módulos de negócio no roteador `this.v1` em `App.ts`.
Por exemplo, `this.v1.use('/boards', boardRoutes.router)` monta as rotas de
quadros sob `/api/v1/boards`. Documente o caminho completo no OpenAPI.

Use POST `/api/v1/columns` com `boardId` e `title`. PATCH e DELETE usam
`/api/v1/columns/:id`. Consulte colunas e cartões em GET `/api/v1/boards/:id`.
Veja as [regras de posição](website/docs/contratos.md#colunas).

POST `/api/v1/cards` cria um cartão com `columnId`, `title` e, opcionalmente,
`description` em Markdown e `dueDate`. PATCH `/api/v1/cards/:id` edita ou move
o cartão. Veja os [exemplos de cartões](website/docs/contratos.md#cartoes).
O health check e o Swagger permanecem em `/api/health` e `/api/docs`,
exclusivos do desenvolvimento local.

Mantenha as regras de negócio em `BoardService.ts` e o acesso a
dados em `BoardRepository.ts`. Reserve `src/core` para código compartilhado
entre módulos.

Use classes para controllers, serviços e repositórios. Passe as dependências
pelo construtor e monte as instâncias manualmente em `App.ts`, como no caso
de `HealthRoutes`, que recebe um `HealthController`.

Use `@core/errors/AppError` e `@modules/health/HealthRoutes` como exemplos
de imports entre pastas. Mantenha imports relativos entre arquivos vizinhos.
O `tsx` lê os aliases do `tsconfig.json` em desenvolvimento e nos testes.
No build, o `tsc-alias` converte os aliases em caminhos relativos para o Node.js.

## Identificadores

Defina a chave primária das entidades de negócio nas migrations com
`id UUID PRIMARY KEY DEFAULT gen_random_uuid()`. Use `UUID` também nas
chaves estrangeiras, sem gerar um novo valor para a referência.

Omita o ID nos dados de criação e no `INSERT`. Recupere o valor gerado
com `RETURNING id`. A migration 003 já criou `public.boards`. Para inserir um quadro com o nome passado pelo driver `pg`, use

```sql
INSERT INTO public.boards (name) VALUES ($1) RETURNING id;
```

O driver `pg` retorna o UUID como string. Para validar IDs recebidos em
parâmetros de rota ou referências, use `ResourceIdSchema` de
`@core/http/ResourceIdSchema`. No OpenAPI, use `#/components/schemas/ResourceId`.
Para ordenação cronológica, use `created_at`.

## Datas e horários

As conexões da API usam UTC. A migration 003 já criou `created_at`,
`updated_at` e o gatilho `audit_timestamps` em `public.boards`. Em tabelas
novas, declare as duas colunas e associe a função da migration 002 na
mesma migration que cria a tabela. Para consultar os instantes de um quadro,
passe o UUID como primeiro parâmetro ao driver `pg`.

```sql
SELECT created_at AS "createdAt", updated_at AS "updatedAt"
FROM public.boards
WHERE id = $1;
```

O banco define os dois instantes na criação e preserva `created_at` nas
alterações. Use `created_at AS "createdAt", updated_at AS "updatedAt"` nas
consultas. O `pg` retorna objetos `Date` e o Express os serializa em ISO 8601
UTC com milissegundos, como `2026-12-15T03:00:00.000Z`. O frontend converte
esses instantes para o fuso do navegador.

Para vencimentos sem hora, use `date` e retorne `dueDate` como `YYYY-MM-DD`
sem conversão de fuso. No SQL, use `to_char(due_date, 'YYYY-MM-DD') AS "dueDate"`.

## Exclusão lógica

Para quadros, colunas e cards, inclua `deleted_at timestamptz(3) DEFAULT NULL`
na migration de criação. O valor nulo indica que o registro está ativo.
Nos repositórios, filtre por `deleted_at IS NULL` nas buscas por ID, listagens,
contagens e alterações comuns. Em consultas com joins, considere também o
estado dos registros relacionados.

Exemplo para quadros, usando o ID como parâmetro `$1`:

```sql
UPDATE boards SET deleted_at = statement_timestamp()
WHERE id = $1 AND deleted_at IS NULL
RETURNING id, deleted_at AS "deletedAt";

UPDATE boards SET deleted_at = NULL
WHERE id = $1 AND deleted_at IS NOT NULL
RETURNING id, deleted_at AS "deletedAt";
```

Os filtros preservam a data original em uma segunda tentativa de exclusão.
O gatilho de auditoria atualiza `updated_at` nas duas operações. Quando
exposto pela API, `deletedAt` é um instante em UTC ou `null`. A modelagem
definirá como tratar os filhos de um registro excluído ou restaurado.

## Respostas HTTP

Use `response.json(success(data))` para consultas e
`response.status(201).json(success(data))` para criação. O health check
retorna `{"data":{"status":"ok"}}`. Em listagens, use
`paginated(items, { page, limit, total })` de `@core/http/responses`.
O campo `data` contém a página atual e `pagination.total` conta todos os
registros da consulta. A primeira página é 1.

Use `throw new AppError(404)` para enviar a mensagem padrão do dicionário
em `src/core/errors/AppError.ts` ou personalize mensagem e código com
`throw new AppError(404, 'Quadro não encontrado.', 'BOARD_NOT_FOUND')`.
O frontend identifica o erro por `error.code` e exibe `error.message`.
Erros inesperados recebem status 500 e uma mensagem genérica.

## Validação

Defina os schemas Zod no módulo do domínio e derive os tipos com `z.infer`.
Em rotas JSON, use `express.json()` e passe ao serviço o resultado de
`CreateBoardSchema.parse(request.body)`. O schema de criação de quadros
remove espaços nas extremidades e aceita nomes de 1 a 100 caracteres.
O middleware responde a erros do Zod com HTTP 400, código `VALIDATION_ERROR`
e uma lista `error.issues` com o caminho (`path`) e a mensagem (`message`) de cada erro.

## Logs

`pnpm run dev` usa Pino com saída legível em desenvolvimento. `pnpm run start`
escreve JSON na saída padrão. Para localizar uma requisição, procure o valor
do cabeçalho de resposta `X-Request-Id` no campo `requestId`.

O log HTTP inclui método, padrão da rota quando disponível, status e duração
em milissegundos. Falhas 5xx usam nível error, respostas 4xx e conexões
interrompidas usam warn. Evite incluir dados do cliente, variáveis de ambiente
ou exceções brutas em mensagens. A remoção de campos sensíveis pelo Pino
só cobre os caminhos configurados e não filtra texto livre.

## Encerramento

Ao receber SIGTERM ou SIGINT, a API fecha o listener HTTP e aguarda as
requisições em andamento. Para liberar recursos como um pool de banco de
dados, passe uma função assíncrona `closeResources` a `registerShutdown`
em `src/server.ts`. Ela roda uma vez, após o fechamento do servidor HTTP.

O prazo total é de 10 segundos. Em caso de falha ou tempo excedido, a API
registra o erro e sai com código 1. O Compose de produção aguarda 15 segundos
antes de forçar a parada do container.

## Deploy

Os workflows atuais executam testes e verificações de segurança. A imagem
construída pelo Trivy fica no runner. A publicação e o deploy são manuais.

Para validar a versão localmente, construa a imagem na raiz do serviço.

```sh
docker build --target production -t kanban-service:local .
```

No host de destino, defina `KANBAN_API_IMAGE` com uma imagem disponível
localmente ou no registro. Para usar o build acima no mesmo host, o valor é
`kanban-service:local`. Forneça `DATABASE_URL` pelo ambiente seguro do processo
com acesso ao PostgreSQL externo e certificado TLS válido. O Compose de produção
não cria o banco. Confira o destino antes de executar a migração.

```sh
docker compose config --quiet
docker compose run --rm api node dist/database/migrate.js
```

Após a migração bem-sucedida, execute `docker compose up -d --wait`.
Use `docker compose ps` para conferir o estado da API.

O Compose verifica internamente se a porta TCP 3001 aceita conexões.
Essa verificação não testa o processamento de requisições HTTP.

Por padrão, o serviço publica `127.0.0.1:3001` para receber conexões de um
proxy no próprio host. Configure `KANBAN_API_BIND` e `KANBAN_API_PORT` se
precisar usar outro endereço ou outra porta. O frontend recebe a URL do
serviço por configuração e acessa somente a interface HTTP da API.
