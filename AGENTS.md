# Kanban Service

## Documentação na mesma entrega

Sempre que uma mudança afetar algo documentado, atualize a documentação
correspondente na mesma entrega. Antes de concluir, procure referências
ao comportamento anterior no `README.md`, em `website/docs/` e, para
contratos HTTP, em `src/core/docs/`. Revise também exemplos, comandos,
valores padrão e motivos registrados nas decisões.

Confira os exemplos afetados contra a implementação. Quando alterar o
Docusaurus, execute `pnpm run docs:build` e informe se a validação falhar.

## Modelagem

Use a skill `manter-modelagem` ao mudar entidades, atributos, relacionamentos
ou migrations de negócio. Confira os diagramas e as decisões em aberto de
`website/docs/modelagem/modelo-de-dados.md` na mesma entrega. Diferencie
propostas futuras de estruturas que o banco já implementa.

## Testes e aprovação humana

Use a skill `validar-testes` ao criar, executar, investigar ou revisar testes
e antes de um commit. Não altere um teste que falhou ou um teste já aprovado
sem autorização humana explícita e específica antes da edição. Na dúvida,
trate testes existentes como aprovados. Isso inclui remoção, formatação,
fixtures, snapshots, expectativas e mudanças na seleção ou execução.

Preserve a falha, explique o resultado esperado e o observado e investigue
a implementação. Se precisar mudar o teste, apresente a proposta e aguarde
autorização. Depois, apresente o diff para nova aprovação humana antes de
commitar. Cada alteração posterior exige nova aprovação. Um pedido genérico
de commit não concede essa autorização. Não contorne o hook nem reduza a
cobertura para passar. A regra prevalece sobre limpeza e formatação automáticas.
