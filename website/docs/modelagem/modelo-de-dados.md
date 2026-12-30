---
title: Modelo de dados
slug: /modelagem
---

# Modelo de dados

Como um cartão muda de coluna? Quem pode participar de um quadro? Os dois diagramas separam as decisões necessárias para organizar o trabalho das que dependerão de contas de usuário.

:::info Estrutura disponível
As [migrations 003 a 005](../migrations.md) criam as seis tabelas do primeiro diagrama e a paleta inicial. Nenhum quadro é cadastrado automaticamente. Usuários e autenticação permanecem como proposta futura.
:::

## Primeiro quadro

Leia as conexões a partir de **Board**. Um quadro pode começar vazio. Cada coluna pertence a um único quadro e cada cartão fica em uma única coluna. A API usa `name` para o quadro e `title` para o cartão. A consulta ordena colunas por quadro e cartões por coluna, em ordem crescente de `position`, com desempate por `id`.

```mermaid
erDiagram
    direction TB
    Board ||..o{ Column : organiza
    Column ||..o{ Card : contem
    Card ||--o{ CardTag : recebe
    Tag ||--o{ CardTag : identifica
    Color ||..o{ Tag : colore

    Board {
        UUID id PK
        string name
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt "Opcional"
    }
    Column {
        UUID id PK
        UUID boardId FK
        string name
        int position
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt "Opcional"
    }
    Card {
        UUID id PK
        UUID columnId FK
        string title
        string description "Opcional"
        int position
        date dueDate "Opcional"
        timestamptz closedAt "Opcional"
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt "Opcional"
    }
    Tag {
        UUID id PK
        string name
        UUID colorId FK
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt "Opcional"
    }
    Color {
        UUID id PK
        string name
        string hex UK
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt "Opcional"
    }
    CardTag {
        UUID cardId PK, FK
        UUID tagId PK, FK
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt "Opcional"
    }
```

### Auditoria e exclusão lógica

As seis tabelas, inclusive `card_tags`, usam `timestamptz(3)`. O gatilho preenche `createdAt` (`created_at`) na criação e atualiza `updatedAt` (`updated_at`) a cada escrita. O campo `deletedAt` (`deleted_at`) fica nulo enquanto o registro está ativo. Veja as [convenções de auditoria](../entidades.md).

O repositório filtra `deleted_at IS NULL` ao listar, consultar e renomear quadros. Na consulta detalhada, aplica o filtro também às colunas e aos cartões. Uma coluna excluída oculta seus cartões nessa consulta sem alterar os registros deles. A API ainda não oferece uma rota de exclusão de quadros.

### Como ler os símbolos

- **PK** identifica um registro. **FK** aponta para outro registro. **UK** indica um valor único.
- `||` significa exatamente um, `o|` significa zero ou um e `o{` significa zero ou muitos. O símbolo fica na ponta da entidade cuja quantidade descreve.
- A linha contínua indica que a identidade do pai participa da chave do vínculo. A tracejada indica que o registro tem identidade própria. A obrigatoriedade é indicada nas pontas.

### Exemplo de movimentação

Suponha que o cartão “Revisar convite” esteja na terceira posição de **A fazer**. Ao movê-lo para o início de **Em andamento**, mudam `Card.columnId` e `Card.position`. A posição da coluna em relação às outras continua em `Column.position`. Os dois campos são inteiros e têm escopos diferentes.

O quadro do cartão é encontrado pela coluna. Evitamos guardar também `Card.boardId` porque a mesma informação poderia divergir. O campo de texto `description` guarda Markdown sem normalizar espaços ou quebras de linha.

As escritas de cartões bloqueiam a linha do quadro na transação, assim como as de colunas. Depois do bloqueio, a API verifica novamente a origem ativa. Uma transferência dentro do quadro reorganiza origem e destino na mesma transação. A ordem inclui cartões inativos e usa o ID para desempatar posições antigas.

Para colunas, a API grava `title` em `columns.name`. Cada escrita bloqueia a linha do quadro com `FOR UPDATE` até o fim da transação. Assim, criações concorrentes consultam o máximo já confirmado. A desativação conserva a posição. Ao mover, a API reordena todas as colunas do quadro, inclusive inativas, a partir de zero e preserva a ordem relativa das demais.

### Etiquetas globais

As etiquetas pertencem a um catálogo global. A relação entre `Card` e `Tag` é **muitos para muitos (N:N)**. Um cartão pode ter zero ou várias etiquetas, e uma etiqueta pode ficar sem uso ou aparecer em vários cartões, inclusive de quadros diferentes.

Por exemplo, o cartão “Revisar convite” do quadro **Produto** pode receber as etiquetas **Urgente** e **Revisão**. O cartão “Renovar certificado” do quadro **Infraestrutura** pode usar a mesma etiqueta **Urgente**, com o mesmo `tagId`.

Cada registro de `CardTag` liga um cartão a uma etiqueta. A chave primária composta por `cardId` e `tagId` impede repetir o mesmo par. Remover **Urgente** de “Revisar convite” exclui apenas esse vínculo e preserva a etiqueta no catálogo e no outro cartão.

### Paleta global de cores

A tabela `colors` (entidade `Color`) reúne as cores predefinidas para todos os quadros. A etiqueta guarda apenas `Tag.colorId`, que referencia `Color.id`. Cada etiqueta exige uma cor. Uma cor pode existir antes de ser usada e servir a várias etiquetas.

Por exemplo, **Urgente** e **Bloqueado** podem compartilhar a cor **Vermelho** (`#DC2626`). Para mudar só **Urgente** para **Laranja** (`#EA580C`), basta trocar seu `colorId`. A mudança aparece em todos os cartões que usam **Urgente**. Alterar o próprio `Color.hex` afetaria todas as etiquetas daquela cor.

O banco exige códigos únicos no formato `#RRGGBB` em maiúsculas. A [paleta inicial](../migrations.md) tem seis cores. A referência `tags.color_id` é obrigatória e pode ser compartilhada por várias etiquetas.

### Datas do cartão

`dueDate` representa um dia do calendário. `createdAt` e `closedAt` representam instantes. Fechar um cartão preserva sua existência no quadro. Um cartão fechado continua visível enquanto ele, a coluna e o quadro estiverem ativos.

## Evolução futura · usuários e acesso

Nesta etapa, `Board` e `Card` são as mesmas entidades do primeiro diagrama. Mostramos apenas suas chaves e o novo vínculo de autoria. O primeiro quadro poderá existir antes do cadastro de qualquer pessoa.

```mermaid
erDiagram
    direction TB
    User ||..o| UserAccess : possui
    Board ||--o{ BoardMember : inclui
    User ||--o{ BoardMember : participa
    User o|..o{ Card : cria

    Board {
        UUID id PK
    }
    BoardMember {
        UUID boardId PK, FK
        UUID userId PK, FK
        string role
    }
    User {
        UUID id PK
        string name
        int position
    }
    UserAccess {
        UUID id PK
        UUID userId FK, UK
        string email UK
        string passwordHash
    }
    Card {
        UUID id PK
        UUID authorId FK "Opcional"
    }
```

### Identidade, participação e autoria

- **User** representa a pessoa. Mantivemos `position` como inteiro no usuário, conforme o desenho atual.
- **BoardMember** vincula uma pessoa a um quadro. A mesma pessoa pode ter um papel diferente em cada quadro. A chave composta proposta evita duplicar a participação.
- **UserAccess** representa uma possível credencial local por pessoa. `passwordHash` guarda o resultado da proteção da senha. A autenticação permanece fora da primeira etapa.
- **Card.authorId** identifica quem criou o cartão. O vínculo opcional permite preservar cartões anteriores à autenticação. O autor e o responsável pela execução podem ser pessoas diferentes.

## Decisões em aberto

1. A ordem dos usuários é global ou cada quadro pode ordenar seus membros? No segundo caso, `position` pertence a `BoardMember`.
2. O banco aceita posições inteiras não negativas, inclusive repetidas. A interface começa a contagem em zero ou um? Como resolver duas movimentações para a mesma posição?
3. Um cartão pode ter vários responsáveis? Se puder, precisaremos representar a atribuição separadamente da autoria.
4. A entrega usa uma data sem horário. Precisaremos também de um horário no futuro?

## Manutenção pelo Codex

A página é somente para leitura. Para propor uma mudança pelo chat, descreva a regra e um exemplo. Por exemplo, “a mesma pessoa pode ocupar posições diferentes em dois quadros”. O Codex atualiza os blocos [Mermaid ER](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) e a explicação neste arquivo. A revisão acontece no diff do Git.
