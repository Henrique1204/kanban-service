# Testes e qualidade de código

## Ciclo local

A API usa `node:test`, `node:assert/strict` e `fetch` do Node. Eles permitem validar o HTTP real sem um servidor externo ou um framework de simulação. `tsx` resolve o TypeScript e os aliases nas suítes em `tests/*.test.mjs`.

```sh
pnpm run check
pnpm exec biome ci
pnpm run build
pnpm run test
```

`pnpm run check` altera arquivos com correções seguras, formatação e organização de imports. Use `pnpm run format` para formatar somente. `biome ci` é a opção de leitura. O compilador detecta erros de tipos que o executor de testes pode não perceber. `biome.json` define espaços, aspas simples e as regras recomendadas. Artefatos gerados e lockfiles ficam fora da formatação.

## Husky antes do commit

Imagine que você preparou uma alteração com `git add`, encontrou uma falha e corrigiu o arquivo no editor. O `pnpm run test` normal enxerga a correção. Se você esquecer de prepará-la, a versão que entraria no commit continua com o erro.

O [Husky](https://typicode.github.io/husky/get-started.html) configura o Git para executar scripts versionados pela equipe. No Kanban, o [pre-commit](https://git-scm.com/docs/githooks#_pre_commit) usa `git checkout-index` para copiar os arquivos preparados para uma pasta temporária dentro de `.husky/_`. O seletor em `scripts/related-tests.mjs` consulta `git diff --cached` e percorre os imports dos testes nessa cópia com o resolvedor do TypeScript. Uma falha na preparação ou nos testes bloqueia o commit. O índice e as edições locais permanecem intactos.

- Alterar só um guia dispensa a execução. Um teste editado entra diretamente na seleção.
- Alterar um módulo seleciona todos os testes que o importam direta ou indiretamente, inclusive por aliases. Uma mudança em `BoardSchema.ts` também alcança os testes da documentação OpenAPI.
- A lista `extra` registra dependências que não aparecem em imports, como a fixture de encerramento e scripts executados em processos filhos. Atualize essa lista ao criar dependências desse tipo. Caminhos calculados em tempo de execução podem escapar da seleção.
- Mudanças no manifesto, lockfile, configuração pnpm ou TypeScript, hook ou seletor afetam a suíte inteira. A cópia usa as dependências instaladas localmente. Depois de alterar versões, atualize a instalação.

### Confira a instalação

Na raiz do serviço, execute `pnpm install --frozen-lockfile` para instalar as dependências e o hook sem acessar o banco. O [setup completo](./migrations.md) também aplica migrations. O ciclo `prepare` do pnpm chama `.husky/install.cjs` em um checkout Git de desenvolvimento. Na imagem Docker não há checkout Git e o instalador não é carregado.

```sh
git config --local --get core.hooksPath
git diff --cached
git hook run pre-commit
```

O primeiro comando deve imprimir `.husky/_`. O segundo mostra o que você preparou. O último roda a validação sem criar commit. Depois de corrigir um arquivo, prepare a correção e repita o último comando. Se o banco de migrations estiver configurado, providencie uma base vazia a cada execução.

O hook segue o código de saída dos testes selecionados. Casos de integração ignorados por falta de banco continuam ignorados localmente. Para executar tudo manualmente, use `pnpm run test`. O Git não verifica a identidade de quem aprovou um teste.

## GitHub Actions {#github-actions}

O workflow `.github/workflows/tests.yml` executa `pnpm install --frozen-lockfile` e `pnpm run test` com Node 24 em cada pull request, grupo da fila de merge e push na main. Não há filtro por arquivos. O job `kanban-service-tests` usa um PostgreSQL 17 temporário com bancos separados para consultas e migrations. A senha é exclusiva do serviço descartável do runner. Não configure credenciais de produção.

O [workflow do Trivy](./trivy.md) roda separadamente e identifica o resultado como `kanban-service-trivy`. Ele verifica os arquivos e a imagem de produção. Nenhum dos dois workflows publica a imagem.

### Comentários e labels no PR {#relatorio-pr}

O workflow `.github/workflows/pr-report.yml` escuta o evento [workflow_run](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run) quando terminam **Testes da API** ou **Segurança da API**. Ele só começa a funcionar depois que o arquivo e o script chegam à branch padrão. Para conferir, execute os checks em um PR aberto e veja a conversa do PR. O disparo manual do Trivy fora de um PR não publica comentários.

Cada verificação mantém um comentário do bot com o commit e um link para a tentativa. Em caso de falha, procure a etapa que falhou ou as contagens e os arquivos de teste identificados. O Trivy distingue achados bloqueantes de erros operacionais. Se o log estiver indisponível ou tiver outro formato, abra a execução pelo link para ver o diagnóstico completo.

O bot cria as labels necessárias e substitui somente a oposta do mesmo check. Os pares são `tests:ok` e `tests:nok`, `trivy:ok` e `trivy:nok`. Uma nova tentativa bem-sucedida atualiza o comentário de falha. Cancelamentos não substituem o resultado anterior. Enquanto um check estiver pendente, confira o SHA do comentário. A proteção de merge continua dependendo dos checks obrigatórios.

O job de publicação usa o `GITHUB_TOKEN` com `issues: write` e `pull-requests: write` para gerenciar labels e comentários em PRs pela API de issues. O acesso às execuções e ao conteúdo do repositório é somente para leitura. O job executa apenas o script da branch padrão, sem instalar dependências do PR. O script compara repositório, branch e SHA, descarta tentativas antigas e extrai campos limitados dos logs.

Para validar uma alteração, aguarde a atualização da branch padrão e execute os checks em um novo PR. Confira as duas execuções de **Resultados no PR**, as labels e os comentários do bot. Se ocorrer HTTP 403, compare as permissões efetivas em **Set up job** com as aceitas pela API (`acceptedPermissions`). Confira também as políticas da organização, a cota restante (`remaining`) e o tempo de espera (`retryAfter`), quando disponíveis. Não publique logs brutos ou tokens em comentários.

### Tornar a verificação obrigatória

O GitHub aplica a proteção no servidor. Publicar o YAML sozinho não bloqueia merges. Depois de publicar o workflow e verificar sua primeira execução em um PR, uma pessoa com acesso administrativo pode importar `.github/rulesets/main-tests.json` em **Settings → Rules → Rulesets → New ruleset → Import a ruleset**. Confira as regras existentes para evitar duplicidade. Como alternativa, com o GitHub CLI autenticado, execute uma vez na raiz do serviço:

```sh
gh api --method POST repos/Henrique1204/kanban-service/rulesets --input .github/rulesets/main-tests.json
gh api repos/Henrique1204/kanban-service/rules/branches/main
```

O modelo importado inclui apenas `kanban-service-tests` em `required_status_checks`. Para exigir os dois resultados, após a primeira execução do Trivy edite o ruleset da `main` e adicione `kanban-service-trivy` em **Require status checks to pass**. Se a regra já existir, edite-a diretamente e evite repetir o POST. A [regra de proteção](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) exige o resultado do GitHub Actions e a branch atualizada com a main. Também pode bloquear pushes diretos sem a verificação. O arquivo local não sincroniza mudanças futuras automaticamente.

### Quando o teste falhar

1. Preserve o caso e compare o esperado com o observado. Investigue primeiro o ambiente e a implementação.
2. Se o contrato mudou, explique qual teste precisa mudar e por quê. Aguarde autorização humana específica **antes de editar** qualquer teste já aprovado ou que tenha falhado.
3. Apresente o diff e os resultados para nova aprovação antes do commit. Uma alteração posterior exige outra aprovação. Isso também vale para dados de apoio, formatação e limpeza de comentários.

O `AGENTS.md` e a skill `validar-testes` orientam essa revisão. Uma execução verde não substitui o consentimento humano. Não desabilite o hook ou afrouxe uma expectativa para liberar o commit.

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

A saída de `pnpm run test` separa testes ignorados de testes aprovados. Se uma variável do banco estiver ausente, registre a cobertura que ficou pendente. Para repetir um caso isolado, execute `node --import tsx --test tests/transaction.test.mjs`.
