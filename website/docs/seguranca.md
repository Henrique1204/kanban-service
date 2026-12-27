# Ambiente e segurança HTTP

## Valide a configuração antes de abrir a porta

`src/core/config/env.ts` lê `.env` com `node:util.parseEnv` somente quando o processo recebe `--local-env` e o ambiente externo não é produção. A ausência do arquivo é permitida. Erros de leitura interrompem o processo. O resultado da leitura não é copiado em massa para `process.env`.

`EnvSchema.safeParse` seleciona os campos conhecidos. No modo normal, valores do processo têm prioridade sobre os do arquivo. O padrão de `PORT` é 3001 e o intervalo válido é de 1 a 65535. `NODE_ENV` admite development, test e production. O valor padrão development por si só não habilita rotas locais.

No Compose de desenvolvimento, `KANBAN_DEV_DB=1` faz a API montar a URL com o segredo local. Em produção, configure `DATABASE_URL` no ambiente. A validação rejeita query e fragmento na URL para evitar opções de conexão inesperadas. O erro lista apenas nomes de campos.

**Para adaptar**, adicione cada chave ao schema e à seleção de valores, documente um exemplo fictício em `.env.example` e teste uma entrada inválida com um segredo artificial. Confira stdout e stderr. `Object.freeze` protege só o primeiro nível do objeto.

## A posição dos middlewares muda a resposta

O [guia do Helmet](./helmet.md) explica cada cabeçalho e a diferença entre as políticas local e de produção.

1. `trust proxy` recebe apenas IPs autorizados. O logger registra a duração desde o início.
2. Helmet adiciona cabeçalhos inclusive aos erros. O HSTS, ativo em produção sem subdomínios, afeta o host inteiro. Confirme HTTPS antes de habilitá-lo.
3. O health check local responde antes do limitador. O Swagger é montado depois e consome cota.
4. O roteador v1 e o fallback 404 passam pelo limitador. O tratamento de erros encerra a cadeia.

O middleware de segurança não substitui autenticação ou autorização. Não envie dados privados enquanto essas decisões estiverem abertas.

## Um limite por cliente

`src/core/middlewares/RateLimiter.ts` usa `express-rate-limit` para contar até 100 requisições em 60 segundos. A resposta excedente usa `AppError(429)`, o cabeçalho `Retry-After` e os cabeçalhos draft-7. O armazenamento em memória foi escolhido para uma instância. Reiniciar o processo zera os contadores. Antes de escalar horizontalmente, avalie um armazenamento comum.

O Nginx em `../nginx.conf` substitui `X-Forwarded-For` pelo endereço que ele observa e limpa `Forwarded`. Configure `TRUSTED_PROXY_IPS` com IPs dos proxies vistos pela API. Se a origem for um balanceador, mapeie todos os saltos antes de confiar em um cabeçalho. Sem essa análise, clientes podem compartilhar a cota do proxy ou usar endereços forjados.

```sh
node --import tsx --test tests/env.test.mjs tests/health.test.mjs tests/rate-limit.test.mjs
```

Em outra aplicação, teste clientes diretos e proxied separadamente. Confira também a ausência de `X-Powered-By` e a presença de `X-Content-Type-Options: nosniff` tanto no sucesso quanto no 404.
