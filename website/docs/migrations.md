# Criação do banco e migrations

## O que acontece no primeiro volume

O PostgreSQL 17 executa `database/init/001_setup.sql` durante a inicialização de um diretório de dados vazio. O arquivo usa comandos do psql para ler a senha em `/run/secrets/pg_app`. Cria a role de login `kanban`, o banco de mesmo nome e restringe o acesso público ao banco. A role é proprietária do banco e pode migrá-lo. Em um ambiente com separação de funções, use credenciais distintas para migração e execução.

Um volume existente não repete esse script. Alterar o arquivo de senha depois da criação não troca a senha da role. Coordene a rotação no PostgreSQL e no segredo montado. Não apague o volume para solucionar uma divergência de autenticação.

## O que acontece a cada inicialização da API no Compose local

1. `src/database/migrate.ts` exige uma conexão válida. O script é um processo separado e fecha o pool em `finally`.
2. `src/database/migrations.ts` ordena os nomes terminados em `.sql`. Use prefixos numéricos com largura fixa.
3. `withTransaction` abre um lote. O bloqueio consultivo transacional serializa executores que usam a mesma chave no banco.
4. O executor confere os arquivos contra `public.schema_migrations`. A assinatura SHA-256 normaliza CRLF para LF, mas continua sensível a comentários, espaços e conteúdo.
5. Cada nova instrução e sua entrada no histórico pertencem à mesma transação. Um erro reverte as alterações do lote. Repetir uma execução bem-sucedida retorna uma lista vazia.

### Arquivos existentes

- `database/migrations/001_setup.sql` revoga de PUBLIC a permissão de criar objetos no schema public. É uma etapa diferente da criação do banco com nome de arquivo semelhante.
- `database/migrations/002_audit_timestamps.sql` define a função de trigger que preenche os instantes. Cada tabela precisa associar a função ao seu próprio gatilho.

## Acrescente uma mudança com segurança

Crie o próximo arquivo na ordem, por exemplo `003_create_boards.sql`. Mantenha as migrations antigas intactas. Use uma nova migration corretiva para desfazer uma alteração já confirmada. O rollback automático só atua no lote ainda aberto. Evite operações que não aceitam transação, como `CREATE DATABASE` ou `CREATE INDEX CONCURRENTLY`, nesse executor.

```sh
# Exporte DATABASE_URL no ambiente do processo antes da execução manual.
npm run db:migrate
npm run db:migrate
```

Na imagem final, execute `node dist/database/migrate.js`. O script manual não recebe `--local-env`. No Compose de desenvolvimento, o segredo vem montado automaticamente.

```sql
SELECT filename, applied_at FROM public.schema_migrations ORDER BY filename;
```

Para outro projeto, altere a chave do bloqueio caso mais de um histórico compartilhe o banco. Teste duas execuções simultâneas, uma alteração indevida de arquivo e uma falha na segunda instrução. O teste `tests/migrations.test.mjs` precisa de seu próprio banco vazio e descartável.
