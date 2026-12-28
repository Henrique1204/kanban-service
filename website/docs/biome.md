---
sidebar_label: Biome
slug: /decisoes/biome
---

# Biome na revisão de código

Dois arquivos podem fazer exatamente a mesma coisa e aparecer inteiros no diff por causa de aspas e indentação. Em outra mudança, um import esquecido pode passar despercebido no meio dessa formatação. O [Biome](https://biomejs.dev/guides/getting-started/) separa essas tarefas para que a revisão se concentre no comportamento.

## Quais recursos usamos?

- O [formatador](https://biomejs.dev/formatter/) escolhe como apresentar o código. O `biome.json` pede espaços para indentar e aspas simples no JavaScript.
- O [linter](https://biomejs.dev/linter/) examina padrões no código e aponta problemas como variáveis sem uso. Habilitamos o conjunto recomendado. Cada regra tem sua própria severidade e nem toda sugestão pode ser aplicada automaticamente.
- A [organização de imports](https://biomejs.dev/assist/actions/organize-imports/) agrupa e ordena importações. Ela está habilitada em `assist.actions.source.organizeImports`.

Escolhemos uma ferramenta local para manter os três comportamentos na mesma configuração. Uma equipe com regras próprias do ESLint precisa verificar equivalência antes de trocar. O ganho em produção é indireto. O Biome roda na revisão, enquanto o TypeScript verifica tipos e os testes exercitam o comportamento.

## Experimente sem editar o projeto

Na raiz da API, depois de `pnpm install --frozen-lockfile`, passe um trecho pela entrada padrão do PowerShell.

```powershell
'const nome="Kanban";console.log(nome)' | pnpm exec biome format --stdin-file-path=exemplo.ts
```

O nome fictício informa ao Biome que deve interpretar TypeScript. A saída esperada tem duas linhas e o arquivo `exemplo.ts` não é criado.

```ts
const nome = 'Kanban';
console.log(nome);
```

Para entender um diagnóstico de lint sem modificar arquivos, consulte a própria regra.

```powershell
pnpm exec biome explain noUnusedVariables
```

Leia os exemplos que a ferramenta apresenta. Imagine uma função que declara `const limite = 100` e depois retorna `42` sem ler a variável. Decida se o retorno deveria usar `limite` ou se a declaração perdeu a finalidade. O formatador sozinho não consegue tomar essa decisão.

## Como revisar uma alteração real

1. Execute `pnpm exec biome check src/App.ts` para inspecionar um arquivo sem gravar mudanças.
2. Para corrigir só esse arquivo, use `pnpm exec biome check --write src/App.ts`. Confira `git diff -- src/App.ts` para um arquivo rastreado. Em arquivo novo, revise o conteúdo completo.
3. Para verificar o conjunto do projeto sem escrever, execute `pnpm exec biome ci`. O [comando ci](https://biomejs.dev/reference/cli/#biome-ci) pode ser usado localmente. O [pnpm install --frozen-lockfile](./decisoes.md#pnpm-ci) é o comando de instalação.
4. Rode `pnpm run build` e os testes relevantes. Uma análise estática bem-sucedida não confirma que o servidor responde.

Os atalhos `pnpm run format` e `pnpm run check` incluem `--write`. O primeiro só formata. O segundo também aplica correções seguras e organiza imports. Sem indicar arquivos, eles podem alterar outros trabalhos em andamento. Não use `--unsafe` como solução automática para um diagnóstico.

## Como ajustar o escopo

A seção `files.includes` do `biome.json` exclui saída compilada, dependências, lockfiles e os guias em `website/docs`. A integração com Git respeita os caminhos ignorados. Isso evita reformatar arquivos gerados e mantém a revisão nos fontes. Para conferir os guias, use `pnpm run docs:build`.

Em outro serviço, comece com a [configuração do Biome](https://biomejs.dev/reference/configuration/), selecione uma pasta de código e rode `check` sem escrita. Revise o volume de mudanças antes de aplicar a formatação geral. Separe essa mudança de uma alteração funcional para facilitar a leitura do diff.
