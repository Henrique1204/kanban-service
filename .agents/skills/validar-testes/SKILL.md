---
name: validar-testes
description: Valida testes do Kanban Service e preserva casos aprovados. Use ao criar ou revisar testes, diagnosticar falhas, mudar fixtures ou critérios de execução, e antes de commits com Husky.
---

# Validar testes do Kanban Service

## Antes de editar

1. Confira `git status --short`, `git diff` e `git diff --cached`. Identifique as mudanças de terceiros e preserve o cenário original.
2. Considere aprovado todo teste existente sem indicação clara em contrário. Proteja também todo teste que falhar, inclusive um teste novo. A regra cobre alterações de qualquer tamanho, exclusão, nomes, comentários, formatação, dados de apoio, snapshots, mocks, tolerâncias, seleção e configuração da suíte.
3. Para ampliar cobertura sem alterar um teste protegido, prefira um arquivo novo em `tests/*.test.mjs`. Exercite o comportamento público com dados fictícios e libere os recursos usados. Não duplique um caso para substituir a verificação original.

## Diante de uma falha

- Reproduza com `node --import tsx --test tests/arquivo.test.mjs`. Informe o comando, o cenário, o esperado e o observado sem divulgar segredos.
- Diferencie regressão na implementação, problema de ambiente e possível mudança de contrato. Corrija o código quando o contrato continuar válido. Reexecute o caso e a suíte completa.
- Não altere o teste para acomodar a implementação. Não desative, enfraqueça ou oculte verificações. Não use filtros, novas exclusões ou repetições até obter uma execução verde como substituto da correção.

## Aprovação obrigatória

Antes de editar um teste protegido, peça autorização explícita de uma pessoa para o caso e a alteração propostos. Explique a evidência, o contrato afetado e a cobertura preservada. Aguarde a resposta. Um pedido genérico para corrigir, limpar ou commitar não autoriza a edição.

Exemplo de solicitação — “O teste de limite espera 429 na chamada 101. A nova especificação prevê 200 chamadas. Posso atualizar o teste para aceitar a chamada 200 e exigir 429 na 201?”

Depois de autorizado, limite o diff ao escopo aprovado. Apresente o diff final e o resultado dos testes. Aguarde nova aprovação humana desse diff antes do commit. Qualquer edição posterior, inclusive limpeza de notas, exige nova aprovação. Não presuma aprovação por silêncio ou por testes verdes.

## Antes do commit

Confira o índice. O pre-commit seleciona testes alterados e relacionados, incluindo dependências indiretas. Verifique se leituras de arquivos e processos filhos estão mapeados em `scripts/related-tests.mjs`. O GitHub Actions executa a suíte completa com PostgreSQL. Registre falhas e casos ignorados separadamente. Os testes de integração requerem bancos descartáveis. Nunca use produção. Se a execução alterar o banco de migrations, prepare outra base vazia para a próxima validação.

Use `git hook run pre-commit` para conferir o conteúdo preparado sem criar commit. O hook do Husky repete a validação no commit real. Não use `--no-verify`, não desligue hooks e não modifique a suíte para contornar uma falha. Se o hook estiver ausente, execute `pnpm install --frozen-lockfile` para reinstalá-lo sem migrar o banco e confira `git config --local --get core.hooksPath`.
