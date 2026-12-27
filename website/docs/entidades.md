# Convenções de entidades

:::note Escopo
Este exemplo demonstra as decisões aprovadas. As migrations atuais ainda não criam quadros, colunas ou cards. Use o exemplo em um banco descartável depois de aplicar a função de auditoria.
:::

## Um exemplo que reúne as convenções

```sql
BEGIN;
CREATE TEMP TABLE exemplo_quadro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER exemplo_auditoria
BEFORE INSERT OR UPDATE ON exemplo_quadro
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

INSERT INTO exemplo_quadro (name) VALUES ('Planejamento')
RETURNING id, created_at, updated_at;

UPDATE exemplo_quadro SET deleted_at = statement_timestamp()
WHERE deleted_at IS NULL RETURNING id, deleted_at;

SELECT count(*) FROM exemplo_quadro WHERE deleted_at IS NULL;

UPDATE exemplo_quadro SET deleted_at = NULL
WHERE deleted_at IS NOT NULL RETURNING id, created_at, updated_at;
ROLLBACK;
```

O exemplo atua sobre a única linha da tabela temporária. Em um repositório real, restrinja a operação por ID e autorização. O retorno do INSERT deve ter um UUID v4. A contagem após a exclusão deve ser zero. Ao restaurar, o ID e a criação permanecem iguais.

## Identidade e tempo

A chave primária garante unicidade e presença. `gen_random_uuid()` gera o valor sem uma biblioteca extra na aplicação. Uma referência recebe o ID existente. Gerar um novo UUID na chave estrangeira quebraria o vínculo. Valide parâmetros com `ResourceIdSchema` em `src/core/http/ResourceIdSchema.ts`. UUID não substitui autorização e não representa a ordem de criação.

`timestamptz(3)` representa um instante com precisão de milissegundos. O gatilho conserva `OLD.created_at` nas alterações e usa `statement_timestamp()` para refletir o começo da instrução, mesmo quando várias instruções pertencem à mesma transação. Duas escritas no mesmo milissegundo podem ter o mesmo valor.

O driver retorna `Date`. Projete `created_at AS "createdAt"` para entregar um nome adequado à API. O JSON usa UTC com sufixo Z e o frontend usa `Intl.DateTimeFormat` para o fuso do usuário. Um vencimento sem horário deve manter o dia escolhido. Use `date` e retorne `to_char(due_date, 'YYYY-MM-DD') AS "dueDate"` para não introduzir uma conversão de fuso.

## Exclusão reversível

Em consultas, alterações, contagens e joins filtre os registros ativos por `deleted_at IS NULL`. Ao excluir, repita o filtro no próprio UPDATE para preservar a primeira data de exclusão. Para restaurar, use `deleted_at IS NOT NULL`. Decida antes da modelagem se a exclusão de um quadro oculta os filhos por consulta ou se os atualiza. Uma chave estrangeira com cascata de DELETE não reage a esse UPDATE.

Os testes `resource-id`, `timestamps` e `soft-delete` em `tests/` cobrem a convenção usando tabelas temporárias. Eles não substituem testes de autorização e persistência do futuro domínio.
