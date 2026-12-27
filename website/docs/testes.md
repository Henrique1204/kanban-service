# Testes e qualidade de código

## Ciclo local

A API usa `node:test`, `node:assert/strict` e `fetch` do Node. Eles permitem validar o HTTP real sem um servidor externo ou um framework de simulação. `tsx` resolve o TypeScript e os aliases nas suítes em `tests/*.test.mjs`.

```sh
npm run check
npm exec -- biome ci
npm run build
npm test
```

`npm run check` altera arquivos com correções seguras, formatação e organização de imports. Use `npm run format` para formatar somente. `biome ci` é a opção de leitura. O compilador detecta erros de tipos que o executor de testes pode não perceber. `biome.json` define espaços, aspas simples e as regras recomendadas. Artefatos gerados e lockfiles ficam fora da formatação.

## Escreva um teste HTTP isolado

```js
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App } from '../src/App.ts';

test('rota privada de desenvolvimento permanece oculta', async context => {
  const app = new App({ mode: 'production' });
  const server = app.express.listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  const url = new URL('/api/health', 'http://127.0.0.1:' + server.address().port);
  const response = await fetch(url);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'NOT_FOUND');
});
```

A porta zero evita colisões. A instância separada também isola o contador do rate limiting. Confira o corpo e o status. Falhar por 429, por exemplo, não comprova que uma rota esteja ausente em produção.

## Escolha o nível de isolamento

- **Sem rede externa.** `responses`, `transaction` e `trivy` validam funções e políticas com entradas controladas.
- **Processos filhos.** `env` e `shutdown` exercitam configuração, encerramento e códigos de saída sem interromper o processo dos testes.
- **PostgreSQL real.** Use `TEST_DATABASE_URL` em um banco descartável e `TEST_MIGRATION_DATABASE_URL` em outro banco vazio. Nunca aponte para produção. A suíte de migrations deixa seu próprio histórico, então prepare uma nova base para cada execução.
- **Segurança.** Use valores fictícios nos testes de logs. Confirme o comportamento de requisições com e sem proxy autorizado.

A saída de `npm test` separa testes ignorados de testes aprovados. Se uma variável do banco estiver ausente, registre a cobertura que ficou pendente. Para repetir um caso isolado, execute `node --import tsx --test tests/transaction.test.mjs`.
