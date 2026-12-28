---
sidebar_label: Pino
slug: /decisoes/pino
---

# Pino e a investigação de requisições

Uma pessoa relata que a API falhou às 14h. Várias outras usaram a mesma rota nesse minuto. Como encontrar a chamada certa sem pedir o corpo da requisição, o cookie ou o token? No Kanban, a resposta leva um identificador e o servidor grava esse mesmo valor junto do resultado.

## Por que usar um logger estruturado?

O [Pino](https://github.com/pinojs/pino/blob/main/docs/api.md) grava eventos com campos separados em JSON. Um coletor pode filtrar `statusCode` igual a 500 ou ordenar por `durationMs` sem procurar palavras numa frase. Com `console.log` precisaríamos padronizar manualmente esses campos, os níveis e a remoção de informações sensíveis em cada ponto de uso.

O Pino oferece níveis de severidade, loggers derivados com campos compartilhados, filtros de dados e destinos de saída. Aqui usamos uma fábrica comum, um evento por requisição e saída padrão. Persistir, pesquisar e alertar sobre esses eventos exige um coletor externo. Grafana e Databricks ainda não estão integrados.

## Siga uma requisição do navegador ao terminal

1. Execute `pnpm run dev`. A configuração em `src/server.ts` ativa [pino-pretty](https://github.com/pinojs/pino-pretty) no desenvolvimento local para apresentar os campos em texto legível.
2. Em outro terminal, rode `curl.exe -i http://localhost:3001/api/health`. Copie o valor de `X-Request-Id`.
3. Procure o mesmo valor em `requestId` no terminal da API. Compare com `curl.exe -i http://localhost:3001/api/inexistente`. A segunda chamada deve ter outro ID, status 404 e nível de aviso.

Em produção, um recorte do primeiro evento em JSON teria este formato, com valores ilustrativos.

```json
{
  "service": "kanban-service",
  "level": 30,
  "requestId": "ed476194-250e-4b44-8971-af2eca9e7fa2",
  "method": "GET",
  "route": "/health",
  "statusCode": 200,
  "durationMs": 2.4
}
```

`src/core/middlewares/RequestLogger.ts` gera o ID no servidor com `randomUUID()`. A rota é o padrão registrado pelo Express. Ele pode aparecer sem o prefixo do roteador e faltar em um 404. Evitar a URL completa reduz a exposição de parâmetros de consulta.

## Como interpretar níveis e duração

O middleware mede o tempo com `performance.now()` e registra o evento ao fechar a resposta. Isso inclui o tempo dos middlewares seguintes. Uma chamada lenta merece investigação, mas essa duração sozinha não localiza a demora no banco.

- **`info` (30)** indica uma conclusão normal, como o 200 do health check.
- **`warn` (40)** identifica 4xx ou interrupção pelo cliente. Muitos 429 juntos justificam consultar a [cota por IP](./rate-limit.md).
- **`error` (50)** identifica respostas 5xx. Essa regra tem prioridade mesmo se a conexão for interrompida.

Se a conexão fechar antes dos cabeçalhos, o status pode faltar. Confira a mensagem de interrupção antes de interpretar essa ausência.

## Como registrar um novo evento

Reutilize o logger recebido pela função. O exemplo abaixo cria uma instância para demonstrar isoladamente a fábrica em `src/core/config/logger.ts`. O segundo argumento de `info` é uma mensagem estável e o primeiro reúne os dados variáveis.

```ts
import { createLogger } from '@core/config/logger';

const logger = createLogger();
logger.info({ count: 3 }, 'Migrations aplicadas');
```

Se uma operação precisar emitir vários eventos, um [logger filho](https://github.com/pinojs/pino/blob/main/docs/api.md#loggerchildbindings-options--logger) como `logger.child({ requestId })` evita repetir o ID a cada chamada. É uma opção para evoluir o serviço. Hoje o middleware já registra o fechamento da requisição.

## Confira se os segredos ficaram de fora

A fábrica configura [`redact`](https://github.com/pinojs/pino/blob/main/docs/redaction.md) com `remove: true`. Teste a remoção com um valor fictício no diretório da API.

```powershell
node --import tsx --input-type=module -e "import {createLogger} from './src/core/config/logger.ts'; createLogger().info({count:3,token:'FICTICIO'},'Teste local')"
```

Procure `count` na saída. O campo `token` e seu valor devem desaparecer. A lista cobre caminhos específicos como `token` e `*.token`. Ela não alcança qualquer profundidade, não reconhece todo nome possível e não limpa texto interpolado. Selecione os campos permitidos antes de registrar. Nunca envie o ambiente inteiro, o corpo ou a conexão do banco ao logger.

Execute `node --import tsx --test tests/logger.test.mjs` para verificar a integração. Consulte também [logs e encerramento](./logs.md) para entender o fim de uma requisição durante uma publicação.
