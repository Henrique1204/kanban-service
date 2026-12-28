---
name: escrever-queries
description: Use ao escrever ou revisar consultas SQL, repositórios PostgreSQL e tratamento de resultados do pg no Kanban Service.
---

# Consultas PostgreSQL

- Escreva os nomes das tabelas por extenso. Use `boards.id` e `columns.board_id`. Evite iniciais como `b`, `c` ou `k`. Quando a mesma tabela aparecer em papéis diferentes, use aliases descritivos que expliquem cada papel.
- Passe valores como parâmetros. Selecione os campos do contrato explicitamente. Confira os filtros de exclusão lógica em cada nível e defina o desempate para listas ordenadas.
- Defina quantas linhas são válidas antes de acessar a primeira. No pg, uma consulta sem registros retorna `rows: []`. Para listas, preserve `[]`. Para uma busca por chave, deixe o serviço tratar a ausência. Para uma escrita que exige uma linha em `RETURNING`, trate a ausência ou duplicidade como falha.
- Diferencie consulta rejeitada, resultado malformado e ausência legítima. Tipos TypeScript não validam dados em execução. Confira o formato, a nulabilidade e os objetos aninhados na fronteira do repositório. Não transforme uma falha de persistência em lista vazia, erro de entrada ou recurso ausente.
- Em `ARRAY(SELECT ...)`, ordene dentro da subconsulta e verifique coleções vazias. Em `json_build_object`, confira chaves, tipos e datas contra o contrato HTTP.
- Use a skill `validar-testes`. Valide o SQL com PostgreSQL descartável e simule retornos anormais separadamente. Consulte `website/docs/banco.md` e `src/modules/boards/BoardRepository.ts` para exemplos.
