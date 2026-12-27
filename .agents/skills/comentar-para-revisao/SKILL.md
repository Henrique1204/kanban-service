---
name: comentar-para-revisao
description: Explica temporariamente o código entregue no Kanban Service e limpa as anotações após aprovação ou antes do commit solicitado. Use em toda criação ou alteração de código, testes, scripts, configuração e na preparação de commits da API.
---

# Comentários para revisão

## Enquanto a entrega aguarda revisão

Leia o diff e identifique o comportamento de cada trecho criado ou alterado.
Escreva em português, em linha própria imediatamente antes do trecho, uma
explicação de intenção, alternativa descartada, consequência ou caso limite
que o revisor precise conhecer. Use uma marca exclusiva de revisão.

```ts
// @revisao: A transação só enxerga as gravações anteriores se todos usarem o mesmo client.
await repository.save(client, input);
```

Use `# @revisao: ` em Dockerfile e YAML, `-- @revisao: ` em SQL fora do histórico,
`/* @revisao: texto */` em CSS e `// @revisao: ` em TypeScript e JavaScript.
Cada linha temporária recebe a marca. Em migrations, mesmo novas, prefira
explicar no guia para que a limpeza posterior não invalide o checksum.
Explique as decisões perto do código, inclusive nos testes. Não narre sintaxe,
não inclua segredos e não insira comentários dentro de strings ou dados.
Não edite migrations com checksum registrado, formatos sem comentários, arquivos
gerados, dependências ou lockfiles para anotá-los. Explique esses casos no
guia correspondente de `website/docs`. Mantenha o guia atualizado com a decisão,
o motivo, a implementação, um exemplo de reutilização e como validar.

Execute `pnpm run review:list`, confira as linhas e rode os testes relevantes.
Entregue as notas junto ao código. Aprovar um plano ou pedir ajustes não
significa aprovar a entrega. Não remova as notas nessa etapa.

## Quando o usuário aprovar a entrega ou pedir o commit

1. Confira `git status --short`, o diff e `pnpm run review:list`. Para aprovação
   parcial use `pnpm run review:clean src/arquivo.ts` com os caminhos aprovados.
   Se houver trechos pendentes no mesmo arquivo, remova manualmente apenas as
   notas dos trechos aprovados. Na aprovação integral, rode `pnpm run review:clean`.
2. Preserve os comentários permanentes, a documentação e todas as edições do
   mantenedor. Verifique o diff da limpeza e repita os testes. Nenhuma
   anotação temporária deve alterar a lógica ou o checksum de uma migration aplicada.
3. A aprovação autoriza a limpeza. Faça commit apenas quando solicitado.
   Antes dele confira também o índice com `git diff --cached`. Se as notas já
   estiverem no índice, atualize apenas os trechos correspondentes, preservando
   alterações parcialmente preparadas. Não registre as notas no histórico.
   Se o mantenedor já tiver feito o commit, limpe a cópia de trabalho e informe
   a diferença, sem reescrever o histórico.
