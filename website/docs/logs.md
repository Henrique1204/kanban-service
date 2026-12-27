# Logs e encerramento controlado

## Parta do ID da resposta

O cliente pode informar o valor de `X-Request-Id` ao relatar um problema. Procure esse valor no campo `requestId` dos logs. Em `src/core/middlewares/RequestLogger.ts`, `randomUUID()` gera o ID no servidor. Se o cliente enviar um identificador, ele não controla o valor registrado.

O relógio monotônico de `performance.now()` mede o tempo decorrido. O evento `close` cobre o fim normal e a interrupção pelo cliente. `writableFinished` distingue os dois casos. Respostas 5xx usam nível error. Respostas 4xx e interrupções usam warn. Para as demais, o nível é info.

```json
{
  "level": 30,
  "service": "kanban-service",
  "requestId": "ed476194-250e-4b44-8971-af2eca9e7fa2",
  "method": "GET",
  "route": "/health",
  "statusCode": 200,
  "durationMs": 2.4
}
```

O exemplo mostra campos selecionados. O padrão da rota pode faltar em um 404. Uma conexão interrompida antes do envio dos cabeçalhos pode não ter status.

## Reutilize o logger sem transportar segredos

Pino escreve JSON em stdout para permitir coleta pelo runtime. `pino-pretty` é um transporte de desenvolvimento que torna a leitura humana mais fácil. A fábrica `createLogger` em `src/core/config/logger.ts` aceita um destino alternativo para testes.

```ts
const logger = createLogger();
logger.info({ count: applied.length }, 'Migrations aplicadas');
```

A primeira defesa é selecionar campos. Evite corpo, headers, SQL com valores e URLs completas. A opção `redact` remove apenas os caminhos configurados. Concatenar um token à mensagem deixa o token visível. Ao adaptar para outro serviço, injete uma credencial fictícia e confirme que ela não aparece no destino. O teste `tests/logger.test.mjs` cobre a resposta e a exceção.

## Pare o processo sem interromper gravações em curso

Em `src/core/shutdown.ts`, SIGINT e SIGTERM acionam a mesma rotina, uma única vez. O servidor para de aceitar conexões, deixa as respostas ativas terminarem e fecha conexões ociosas. O listener de `finish` cobre conexões que voltariam a keep-alive durante a parada. Só depois o callback libera o pool.

O prazo interno é 10 segundos. O Compose de produção concede 15, deixando margem para o Node encerrar antes de o Docker intervir. Se a limpeza falhar, o processo sinaliza erro. Um recurso preso até o limite causa saída forçada.

```ts
registerShutdown(server, logger, {
  closeResources: async () => {
    await pool?.end();
  },
});
```

Se adicionar outra conexão, inclua a liberação nesse callback e verifique se a falha de uma não impede liberar a outra. Execute `node --import tsx --test tests/logger.test.mjs tests/shutdown.test.mjs`. A fixture usa processo filho para isolar o código de saída e simula sinais de forma portátil.
