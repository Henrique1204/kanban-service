---
title: Arquitetura e execução
---

# Do processo ao controlador

## Dois pontos de entrada

`src/server.ts` inicia o processo. A leitura do ambiente ocorre nos imports. Depois, `connectDatabase` testa o banco, se configurado. Só então o processo abre a porta e registra o encerramento. Isso evita aceitar tráfego com uma conexão obrigatória quebrada.

`src/App.ts` instancia o Express, monta middlewares e injeta os controllers nas rotas. Instanciar `App` por si só não abre portas. Isso permite a um teste trocar logger, modo e proxies sem carregar a infraestrutura do servidor.

```ts
const app = new App({ mode: 'test' });
const server = app.express.listen(0, '127.0.0.1');
// O sistema escolhe uma porta disponível. Aguarde listening antes do fetch.
```

Veja `tests/versioning.test.mjs` para o ciclo completo, inclusive a liberação da porta.

## TypeScript em desenvolvimento e produção

O Node 24 executa o serviço. TypeScript verifica os limites entre módulos e Express recebe requisições HTTP. No desenvolvimento, `tsx` resolve aliases em tempo de execução e `node --watch` reinicia o processo. O comando de desenvolvimento não faz a verificação completa de tipos.

`tsconfig.json` usa `strict`, `NodeNext`, alvo ES2023 e `noEmitOnError`. O modo `erasableSyntaxOnly` mantém o código compatível com a remoção nativa de tipos. Isso permite ao executor de migrations usar imports relativos com `.ts`. Mantenha aliases fora do caminho executado diretamente pelo Node sem `tsx`.

```sh
pnpm run dev:local
# Em outro terminal, valide a saída de produção
pnpm run build
```

`tsc` converte os imports relativos com `rewriteRelativeImportExtensions`. Os caminhos de `@core/*` e `@modules/*` informam o TypeScript sobre a estrutura de pastas, mas o JavaScript compilado ainda precisa de caminhos válidos. `tsc-alias --resolve-full-paths` reescreve esses aliases para imports relativos com extensão. Pare o servidor de desenvolvimento antes de executar `pnpm run start` na mesma porta.

Os pacotes `@types/node`, `@types/express`, `@types/pg` e `@types/swagger-ui-express` descrevem as APIs para o compilador. Mantenha-os no ambiente de build e confira a compatibilidade com cada biblioteca ao atualizar uma versão principal.

## Adicionar um módulo {#adicionar-um-modulo}

Use `src/modules/health` como exemplo mínimo. `HealthRoutes` recebe o controller pelo construtor. A rota trata apenas GET porque o Express também atende HEAD e OPTIONS automaticamente em determinados registros. `HealthController` delega a montagem do corpo a `success`.

Para um domínio com persistência, organize os arquivos em `src/modules/boards`. O esquema abaixo ilustra a montagem futura, após a criação das classes e a passagem do pool para a aplicação.

```ts
const repository = new BoardRepository(pool);
const service = new BoardService(repository);
const controller = new BoardController(service);
this.v1.use('/boards', new BoardRoutes(controller).router);
```

- **Rotas** definem verbos, caminhos relativos e parsing. Não repita `/api/v1` no módulo.
- **Controller** valida dados externos e escolhe o status HTTP.
- **Service** coordena regras e limites transacionais. Evite importar tipos do Express aqui.
- **Repository** executa SQL parametrizado e devolve objetos do domínio.

Ao adaptar para outra API, comece só pelas camadas que têm trabalho real. Passe dependências no construtor para substituir o acesso ao banco por um objeto controlado nos testes. Mova para `src/core` somente o que é compartilhado.

Verifique a montagem com `node --import tsx --test tests/versioning.test.mjs tests/health.test.mjs`. Os testes registram uma rota temporária e demonstram que não há acesso pela raiz ou por outra versão.
