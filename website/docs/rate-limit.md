---
sidebar_label: express-rate-limit
slug: /decisoes/rate-limit
---

# express-rate-limit e a cota por cliente

Imagine que uma tela repita uma consulta sempre que recebe um erro. Se a repetição for imediata, uma aba aberta pode manter a API e o banco ocupados. Queremos interromper esse ciclo antes que a próxima consulta chegue ao banco e informar ao cliente quando tentar novamente.

## O que a biblioteca faz?

O [express-rate-limit](https://express-rate-limit.mintlify.app/reference/configuration) é um middleware. Ele identifica o cliente, incrementa um contador e decide se encaminha a chamada à próxima etapa. A **janela** é o intervalo em que as chamadas são contadas. A **chave** identifica qual contador usar. Aqui a chave vem do endereço IP, pois ainda não há contas autenticadas.

Poderíamos implementar contadores e controlar sua expiração manualmente. A biblioteca já trata esse ciclo, o agrupamento de endereços IPv6 e os cabeçalhos que explicam a cota. Ela também permite trocar o armazenamento e criar limites por rota. Usamos uma política comum para começar.

## Como montamos a política

Em `src/core/middlewares/RateLimiter.ts`, `createRateLimiter()` devolve o resultado desta chamada.

```ts
rateLimit({
  windowMs: 60_000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_request, _response, next) => next(new AppError(429)),
});
```

1. `windowMs` define 60 segundos e `limit` permite até 100 chamadas por chave nessa janela. As 100 podem chegar de uma vez. A configuração não distribui as chamadas uniformemente.
2. `standardHeaders` escolhe o formato combinado e `legacyHeaders` desliga os antigos campos `X-RateLimit-*`. Assim o cliente tem um formato para interpretar.
3. `handler` encaminha o excesso ao tratamento de erros da API. O consumidor recebe o mesmo formato JSON das outras falhas, com [HTTP 429](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429).

Em `src/App.ts`, `this.express.use(createRateLimiter())` aparece depois do health check e antes do roteador de negócio e do Swagger. Uma chamada a uma rota inexistente também conta. Abrir o Swagger gasta várias chamadas porque a página baixa scripts, estilos e a especificação.

## Aprenda a ler a resposta

Inicie `pnpm run dev` na raiz do serviço. Em outro terminal PowerShell, consulte uma rota inexistente duas vezes. O 404 é intencional.

```powershell
curl.exe -i http://localhost:3001/api/inexistente
curl.exe -i http://localhost:3001/api/inexistente
```

Na primeira chamada de uma janela vazia, procure algo como:

```http
RateLimit-Policy: 100;w=60
RateLimit: limit=100, remaining=99, reset=60
```

`w` é a duração da janela em segundos. `remaining` é o saldo após a chamada e `reset` estima quantos segundos faltam para renovar a cota. A segunda chamada deve reduzir o saldo se continuar na mesma janela. Ao exceder o limite, respeite [`Retry-After`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After) antes de repetir. Repetir imediatamente só prolonga o tráfego inútil.

Para observar o bloqueio sem consumir a cota de quem usa o servidor local, rode `node --import tsx --test tests/rate-limit.test.mjs`. Os testes criam uma aplicação isolada. Ao adaptar o limite, mantenha um teste para a última chamada permitida e outro para a primeira recusada.

## Como escolher a cota em produção?

Os 100 pedidos por minuto são um ponto de partida. Por exemplo, se cada atualização de uma tela fizer cinco chamadas a cada três segundos, uma aba já consome 100 em um minuto. Meça a frequência da tela e os 429 legítimos antes de ajustar. Pessoas no mesmo escritório podem compartilhar um IP.

Atrás de um [proxy do Express](https://expressjs.com/en/guide/behind-proxies.html), confira quem informa o endereço de origem. Configure apenas os intermediários confiáveis em `TRUSTED_PROXY_IPS` e verifique se eles substituem os cabeçalhos recebidos do cliente. Veja a [configuração do Kanban](./seguranca.md).

O contador em memória é perdido no reinício. Duas réplicas têm dois saldos. Quando a cota precisar valer para todas elas, use um [armazenamento compartilhado](https://express-rate-limit.mintlify.app/reference/stores) ou aplique o limite no gateway. Para uma operação cara, monte um limitador específico antes do seu handler. Se a rota já recebe o limitador global, ambas as cotas serão aplicadas.
