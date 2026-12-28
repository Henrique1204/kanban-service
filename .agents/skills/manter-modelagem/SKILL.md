---
name: manter-modelagem
description: Mantém o modelo de dados do Kanban no Docusaurus. Use para editar diagramas Mermaid, revisar cardinalidades ou alterar entidades, atributos, relações e migrations de negócio.
---

# Manter a modelagem do Kanban

1. Leia `website/docs/modelagem/modelo-de-dados.md`, as migrations e os schemas afetados. Compare o pedido com o estado do código e identifique o que é proposta, decisão aprovada ou implementação.
2. Edite os blocos Mermaid no Markdown. Preserve o modo somente leitura e a separação entre o primeiro quadro e a evolução futura. Não gere SVG manual nem mantenha outra cópia editável do modelo.
3. Verifique os dois lados de cada relação, nulabilidade, chaves, unicidade e escopo. Por exemplo, uma posição por quadro pertence ao vínculo com o quadro. Se a regra ainda estiver em aberto, registre a dúvida sem assumi-la como aprovada.
4. Atualize a explicação, os exemplos e as referências afetadas. Um pedido de desenho por si só não autoriza criar tabelas, endpoints ou alterar testes.
5. Rode `pnpm run docs:build` e confira a renderização dos dois diagramas em `/modelagem`. Verifique títulos, chaves e relações nos dois temas. Informe limitações da verificação.
