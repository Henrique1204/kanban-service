---
toc_max_heading_level: 3
---

# Registro de decisões

Para entender o que acontece ao preparar o projeto, comece por [pnpm install --frozen-lockfile](#pnpm-ci). Para acompanhar uma requisição, comece pelo [Express](#express). As escolhas abaixo já estão em uso. No fim da página, separamos as convenções previstas para as entidades e o trabalho adiado.

## O que realmente precisamos hoje?

Experimente `GET /api/health` com `pnpm run dev`. O Node recebe a conexão, o Express encaminha a chamada, o Helmet acrescenta cabeçalhos e o logger usa Pino para registrar o resultado. A rota poderia responder sem Pino e Helmet. Perderíamos contexto para investigar falhas e teríamos de manter os cabeçalhos por conta própria. O banco sequer participa dessa consulta.

Agora imagine **mover um cartão**. É um cenário futuro. O Zod poderia rejeitar uma posição inválida antes da consulta. O serviço ainda precisaria conferir se o usuário tem acesso ao quadro. O driver `pg` enviaria as consultas ao PostgreSQL, que confirmaria juntas as alterações de posição. Se a última falhasse, a transação permitiria desfazer as anteriores. Cada ferramenta cobre um risco diferente.

**Como ler as referências de mercado.** Pesquisas mostram o que os participantes usam ou desejam usar. Uma recomendação oficial indica compatibilidade com um ecossistema. As comparações com alternativas abaixo são avaliações para este serviço. Não medimos desempenho entre bibliotecas nem assumimos que popularidade garante segurança.

## Instalação e dependências

### pnpm e versões exatas

Se duas pessoas instalarem a API em dias diferentes, uma atualização indireta pode fazer um teste falhar só em uma máquina. Usamos pnpm 12.16.1 para controlar quais dependências podem executar scripts e compartilhar o cache local com o frontend. No Node 24 com Corepack, execute `corepack enable pnpm` e `corepack install -g pnpm@12.16.1`.

O `package.json` fixa as dependências diretas. Por exemplo, `"express": "5.3.0"` identifica a versão que revisamos. O `pnpm-lock.yaml` registra também os pacotes que o Express usa internamente. Fixar apenas o Express deixaria parte da instalação em aberto. O custo dessa escolha é revisar e atualizar os dois arquivos quando mudamos uma dependência direta.

### pnpm run setup e pnpm install --frozen-lockfile {#pnpm-ci}

Ao clonar o projeto ou trocar de branch, queremos descobrir se os arquivos versionados bastam para montar o ambiente. [`pnpm install --frozen-lockfile`](https://pnpm.io/cli/install) exige um lockfile compatível com o manifesto e reutiliza arquivos já instalados quando possível. Pode executar scripts de instalação. Ele não reescreve o manifesto nem o lockfile.

**Exemplo de falha.** Se alguém mudar a versão exata do Express só no `package.json`, o comando falha. Confira o diff. Se a troca foi intencional, faça a triagem da versão, use `pnpm add` para atualizar a resolução e revise o lockfile junto com o manifesto. Se a alteração foi acidental, corrija o manifesto. Apagar o lockfile perderia a referência que queremos conferir.

- Na raiz do serviço, `pnpm run setup` chama `pnpm run setup:dev`, que executa `pnpm install --frozen-lockfile` e aplica as [migrations](./migrations.md) no Compose independente. O projeto pai tem seu próprio banco de desenvolvimento. Para instalar somente as dependências da API, use `pnpm install --frozen-lockfile`.
- `pnpm run docs:setup` executa `pnpm --dir website install --frozen-lockfile`. Só a instalação de `website/` é refeita.
- Na etapa `prod-deps` do Alpine, `pnpm install --frozen-lockfile --prod` instala as dependências de produção. A imagem final recebe os módulos prontos e executa Node diretamente. O código já foi compilado em outra etapa.

O comando funciona localmente, sem configurar uma esteira de integração contínua. O [`ci` do Biome](#biome) tem outra função.

### Prazo de sete dias

Uma versão recém-publicada pode ser retirada ou receber um alerta nas primeiras horas. Os arquivos `pnpm-workspace.yaml` da API e do site combinam `saveExact: true` com `minimumReleaseAge: 10080` para dar tempo à triagem antes de adotar uma publicação. O prazo também pode atrasar uma correção legítima.

Use `pnpm run security:age` para conferir a idade das versões do serviço. Reproduzir o lockfile com `pnpm install --frozen-lockfile`, conferir a data de publicação e consultar vulnerabilidades conhecidas respondem a três perguntas diferentes.

### Trivy

[Execute os dois scanners e interprete um alerta](./trivy.md).

Uma biblioteca JavaScript pode estar em dia enquanto um pacote do sistema na imagem continua vulnerável. O Trivy permite investigar os arquivos do projeto e a imagem construída com a mesma ferramenta. Executá-lo pelo Docker padroniza a versão do scanner e exige que o Docker esteja disponível.

Compare `pnpm run security:fs` com `pnpm run security:image`. Se o alerta existir só na imagem, investigue a camada que trouxe o pacote antes de alterar o manifesto da API. Toda exceção exige justificativa. O prazo padrão de reavaliação é um mês.

Veja a [triagem de dependências](./dependencias.md).

## Execução e arquitetura

### Node.js 24

O Node executa o processo HTTP, os scripts de manutenção e os testes. Usamos a mesma versão principal localmente e na imagem para que recursos nativos como `fetch`, `--watch` e o executor de testes estejam disponíveis nos dois ambientes. Ao trocar a versão, precisamos conferir também os tipos de Node e a imagem base.

**Suporte em produção.** A [política do Node](https://nodejs.org/en/about/previous-releases) recomenda versões com suporte de longo prazo (LTS) em produção. A linha 24 atende a esse critério. O prazo de suporte é motivo para planejar atualizações mesmo quando a aplicação continua funcionando.

`src/server.ts` abre a porta. `src/App.ts` monta a aplicação. Essa separação permite testar a mesma configuração HTTP numa porta livre escolhida pelo sistema, mesmo com a API de desenvolvimento aberta.

### TypeScript

Uma alteração no formato de uma resposta pode quebrar quem a consome dentro do serviço. O modo estrito do compilador permite detectar usos incompatíveis durante o build. Os pacotes `@types` descrevem as APIs de bibliotecas para o compilador. Uma declaração de tipo não inspeciona o JSON recebido pela rede. Essa verificação cabe ao [Zod](#zod).

### Pacotes de tipos

`@types/node` descreve recursos como `process`. `@types/express` descreve requisições e respostas. `@types/pg` descreve conexões e resultados de consultas. `@types/swagger-ui-express` permite conferir como a interface de documentação é montada. Eles ajudam o editor a sugerir parâmetros e o compilador a sinalizar chamadas incompatíveis. Nenhum precisa rodar no servidor final.

Essas declarações externas seguem o modelo do [DefinitelyTyped](https://www.typescriptlang.org/docs/handbook/declaration-files/consumption.html). Quando uma biblioteca já distribui os próprios tipos, como o Zod, instalar outro pacote de tipos pode gerar conflitos.

### tsx no desenvolvimento

`pnpm run dev:local` combina `node --watch` com `--import tsx`. O Node reinicia o processo ao detectar mudanças e o `tsx` permite executar o fonte TypeScript sem gerar `dist/` a cada edição. O Compose chama esse mesmo script dentro do contêiner. Os testes usam o mesmo carregador. Uma inicialização bem-sucedida ainda pode esconder erros de tipo, por isso também executamos `pnpm run build`.

### tsc, módulos ESM e tsc-alias

O `tsc` confere os tipos e emite JavaScript com os módulos nativos do Node (ESM). O alias `@core/` mantém os imports legíveis quando um arquivo muda de pasta. Há uma diferença importante entre encontrar o arquivo durante a compilação e carregá-lo no processo final.

O compilador entende o mapeamento do `tsconfig.json`, mas pode manter `@core/` no JavaScript. Por isso `tsc-alias --resolve-full-paths` reescreve os caminhos após a compilação. Para verificar essa etapa, use `pnpm run build` e depois `pnpm run start`. O segundo comando executa `dist/server.js` sem o carregador de desenvolvimento.

### Express 5 {#express}

O Express associa métodos e caminhos HTTP a funções e permite encadear etapas comuns. Precisamos aplicar proteção e logs a várias rotas, com exceções específicas. Em `src/App.ts` a ordem de registro torna essas exceções visíveis. Por exemplo, em desenvolvimento o health check responde antes do limitador e o Swagger passa por ele.

O Express 5 encaminha rejeições de promessas retornadas pelos handlers ao tratamento de erros. Isso permite centralizar a resposta de falha. A ordem ainda importa. Uma rota registrada depois da resposta padrão de 404 ficaria inacessível.

**Quando reconsiderar.** O [guia do Express](https://expressjs.com/en/guide/error-handling.html) explica o fluxo assíncrono da versão 5. Express deixa a estrutura de pastas e a montagem das dependências a cargo da equipe. Em uma organização que precisa impor a mesma arquitetura a muitos serviços, as convenções de um framework como NestJS podem compensar o aprendizado adicional.

### Módulos por domínio

Uma mudança em quadros pode envolver rota, validação, regra de negócio e SQL. Agrupar esses arquivos por recurso permite revisar a mudança dentro de um módulo. O que vale para qualquer recurso, como o formato de erro, fica em `core`. Só vale extrair uma regra para lá quando os domínios realmente compartilham o mesmo comportamento.

### Classes e injeção manual

Passar as dependências pelo construtor deixa explícito o que cada classe precisa para funcionar. Por exemplo, um futuro serviço de quadros poderá receber um repositório real na aplicação e uma implementação em memória no teste. Assim o teste de uma regra independe do PostgreSQL.

A montagem explícita em `App` facilita seguir a criação dos objetos sem aprender a configuração de um contêiner. Se ela crescer, extraia a montagem de cada domínio para uma fábrica. Veja [como adicionar um módulo](./arquitetura.md#adicionar-um-modulo).

## Contrato HTTP

### Zod {#zod}

[Experimente a validação de nomes de quadros](./zod.md).

O cliente pode enviar um campo ausente, um número no lugar de texto ou um nome composto apenas por espaços. O schema de criação de quadro aplica `trim` antes de verificar o tamanho. Assim, `"   "` falha mesmo tendo três caracteres na entrada. POST e PATCH validam `name`, o mesmo campo usado na modelagem e nas respostas. A interface exibe esse nome como título. O repositório usa consultas parametrizadas.

Escolhemos Zod porque a mesma definição valida a entrada, permite inferir o tipo TypeScript e fornece parte da documentação. Transformações como remover espaços precisam de exemplos e testes, pois o contrato gerado pode não expressar toda a transformação.

**No ecossistema TypeScript**, o [tRPC recomenda Zod](https://trpc.io/docs/server/validators) para validação. Para nós, a vantagem é partir do código TypeScript e gerar o contrato. Se uma organização já distribuir contratos JSON Schema usados por várias linguagens, validar diretamente esses documentos com Ajv pode evitar manter duas definições.

### AppError e dicionário de erros

O dicionário dá uma mensagem e um código padrão para cada status conhecido. Isso evita que cada rota invente uma resposta diferente para a mesma falha. Quando o consumidor precisa distinguir situações, `new AppError(404, 'Quadro não encontrado.', 'BOARD_NOT_FOUND')` especializa o erro.

O frontend pode decidir o que exibir pelo código, mesmo se a mensagem mudar. Essa estabilidade torna a mudança de um código uma alteração de contrato. Falhas inesperadas recebem uma resposta genérica para evitar a exposição de detalhes internos.

### OpenAPI 3.1

[Leia o contrato de uma operação no Swagger e no JSON](./swagger.md).

O frontend precisa consultar formatos de entrada, respostas e erros sem ler as classes da API. OpenAPI registra esses dados em um documento que outras ferramentas conseguem processar. A versão 3.1 permite incorporar os schemas JSON produzidos pelo Zod. Ainda precisamos manter caminhos, métodos e exemplos alinhados às rotas. Veja o [fluxo de validação](./contratos.md).

### Swagger UI

[Execute uma chamada local pelo Swagger UI](./swagger.md).

`swagger-ui-express` lê o contrato e oferece uma interface para experimentar requisições em `/api/docs/`. Compare a tela com `/api/docs/openapi.json` para identificar se um campo ausente já falta no documento de origem. Como essa interface serve ao desenvolvimento, a biblioteca fica nas dependências de desenvolvimento e a rota fica fora da produção.

### Versão da API e health check

Reservamos `/api/v1` para recursos de negócio. Se uma mudança incompatível exigir uma segunda versão, clientes antigos poderão continuar usando a primeira durante a migração. Manter duas versões tem custo, então uma rota adicional compatível pode continuar em `v1`.

`GET /api/health` confirma localmente que o processo responde por HTTP. Não comprova que uma consulta ao banco funcionará. Assim como o Swagger, fica fora do prefixo versionado e só é registrado em desenvolvimento. Uma plataforma de produção que exija sondas precisará de uma decisão própria sobre acesso e dependências verificadas.

## Segurança e operação

### Configuração de ambiente

Um endereço de banco inválido só descoberto na primeira consulta gera uma falha difícil de diagnosticar. Validamos a configuração com Zod ao iniciar e limitamos quais chaves locais são carregadas. `--local-env` habilita a leitura local no desenvolvimento. Em produção, o ambiente fornece os valores.

Essa separação permite promover a mesma imagem entre ambientes sem incluir credenciais no código. A validação confere o formato. A equipe que opera o serviço ainda precisa controlar acesso, entrega e rotação dos segredos.

### Helmet

Consulte [Helmet e os cabeçalhos de segurança](./helmet.md) para acompanhar a configuração em `src/App.ts`, entender cada valor enviado e conferir as respostas da API.

Cabeçalhos HTTP são instruções que o servidor envia junto com a resposta. Por exemplo, `X-Content-Type-Options: nosniff` orienta o navegador a respeitar o tipo declarado do conteúdo. O Helmet aplica um conjunto dessas instruções em um só ponto. Sem ele, precisaríamos configurar e testar cada cabeçalho na API ou no proxy.

**Em produção**, a política HSTS orienta o navegador a usar HTTPS em acessos futuros. Habilitá-la em uma máquina de desenvolvimento pode atrapalhar o uso local de HTTP. A política do serviço restringe essa opção à produção. Confira os cabeçalhos com `curl -i http://localhost:3001/api/health` no ambiente local.

**Critério de mercado.** O [guia de segurança do Express](https://expressjs.com/en/advanced/best-practice-security.html#use-helmet) recomenda Helmet. Se um gateway já definir esses cabeçalhos, confira a resposta final para evitar políticas conflitantes. Eles não controlam quem pode ler um quadro.

### Proxy confiável

Um proxy é um servidor intermediário que recebe a chamada do navegador e a encaminha à API. Se o Express enxergar apenas o endereço do proxy, todos os usuários poderão consumir uma única cota. Se aceitar qualquer endereço declarado pelo cliente, a contagem perde confiabilidade.

`TRUSTED_PROXY_IPS` identifica os intermediários em que podemos confiar. No projeto pai, o proxy substitui o cabeçalho de origem. Ao trocar a infraestrutura, valide o caminho real de duas chamadas de clientes distintos antes de ajustar a cota.

### express-rate-limit

[Acompanhe a cota e entenda o bloqueio HTTP 429](./rate-limit.md).

Imagine uma tela com um erro que repete a mesma chamada sem parar. O limitador conta requisições por IP em uma janela de tempo e devolve HTTP 429 quando a cota acaba. A configuração atual permite 100 por minuto nos caminhos protegidos. Isso pode evitar que a repetição chegue ao banco.

**Por que usar aqui?** Um contador em memória protege uma instância sem exigir outro serviço. Há dois limites práticos. Um escritório pode compartilhar um único IP e três réplicas podem manter três contadores diferentes. Para exigir uma cota global, avalie um [armazenamento compartilhado](https://express-rate-limit.mintlify.app/reference/stores) ou um gateway. Essa escolha depende da topologia de produção. Veja a [política HTTP](./seguranca.md).

### Pino

[Encontre uma requisição nos logs e teste a remoção de segredos](./pino.md).

Se um usuário relatar lentidão, mensagens soltas como “requisição concluída” dizem pouco. O Pino escreve eventos JSON na saída padrão. Campos separados permitem procurar respostas 500 por rota ou analisar duração sem interpretar frases. A API seleciona os campos registrados e evita gravar a URL completa com parâmetros potencialmente sensíveis.

**Por que esta biblioteca?** Poderíamos montar objetos e serializá-los em cada chamada de `console.log`. Com Pino, níveis e regras de ocultação ficam centralizados. A [integração nativa do Fastify com Pino](https://fastify.dev/docs/latest/Reference/Logging/) é um exemplo de uso no ecossistema Node. Aqui a integração com Express é nossa. Pesquisa histórica, retenção e alertas ainda exigem infraestrutura externa.

### pino-pretty

Durante o desenvolvimento, ler dezenas de objetos JSON no terminal dificulta encontrar o evento de interesse. `pino-pretty` apresenta os campos em formato legível. É uma conveniência removível. Em produção preservamos JSON para que coletores possam filtrar os campos diretamente. Se a equipe usar um visualizador local de JSON, pode dispensar essa dependência.

### Identificador da requisição

Duas pessoas podem receber um erro na mesma rota no mesmo segundo. A API gera um UUID por chamada e devolve `X-Request-Id`. Com esse valor, o suporte pode procurar o evento correspondente sem pedir o corpo da requisição. Gerar o valor no servidor evita reutilizar uma identificação arbitrária enviada pelo cliente. Para acompanhar uma operação entre vários serviços, seria preciso propagar contexto entre eles.

### Encerramento do processo

Durante uma publicação, o orquestrador pode encerrar a instância enquanto ela aguarda uma consulta. Ao receber `SIGTERM` ou `SIGINT`, o servidor deixa de aceitar novas conexões e dá tempo às chamadas em andamento antes de fechar o banco. O prazo interno de 10 segundos cabe nos 15 segundos do Compose. Uma operação mais longa ainda pode ser interrompida. Veja [logs e encerramento](./logs.md).

## Persistência e infraestrutura

### PostgreSQL 17

Um quadro poderá ter colunas e cada coluna poderá ter cartões. Uma chave estrangeira permite ao banco impedir que um cartão aponte para uma coluna inexistente, mesmo que dois processos escrevam ao mesmo tempo. Uma transação permite confirmar ou desfazer em conjunto várias mudanças, como mover um cartão e reorganizar posições.

Essas garantias relacionais motivam o PostgreSQL. A versão 17 fixa a família usada no ambiente local. A escolha exige operar backups, testar restauração e planejar upgrades. Na [pesquisa Stack Overflow de 2025](https://survey.stackoverflow.co/2025/technology/), PostgreSQL liderou entre bancos tanto em interesse de novos usuários quanto em intenção de continuar usando. Esses indicadores medem preferência, não desempenho. A integridade do exemplo depende das restrições que ainda vamos modelar.

### pg, o driver do PostgreSQL

O driver traduz chamadas JavaScript para o protocolo do banco. Por exemplo, em `pool.query('SELECT $1::int AS id', [42])` o SQL e o valor viajam separados. Isso evita concatenar entrada do usuário à consulta. O pool mantém um conjunto de conexões reutilizáveis para que cada chamada HTTP não precise abrir uma sessão do zero.

Escolhemos escrever SQL diretamente. Um ORM poderia mapear linhas para objetos e gerar consultas comuns. Com `pg` vemos o SQL e os bloqueios envolvidos, mas assumimos mapeamento e manutenção das consultas. Um critério para reavaliar é a repetição de mapeamentos em vários módulos.

**Falha de produção que queremos evitar.** Duas chamadas a `pool.query` podem usar conexões distintas. Uma transação precisa da mesma conexão do início ao fim. O helper `withTransaction` centraliza esse cuidado e o rollback em caso de erro, seguindo a [orientação do node-postgres](https://node-postgres.com/features/transactions). Veja o [guia do banco](./banco.md).

### Inicialização e migrations

O script `database/init/001_setup.sql` prepara um volume novo. Um banco que já tem dados não repete essa inicialização a cada reinício. Para entregar mudanças também a esse banco, `pnpm run db:migrate` aplica arquivos SQL ordenados e registra o histórico em `schema_migrations`.

Se duas instâncias iniciarem juntas, um bloqueio coordena a execução. Um resumo criptográfico do arquivo permite detectar edição de uma migration antiga. Corrija uma mudança publicada com uma nova migration. Manter esse executor próprio exige testar concorrência e falhas de transação. Veja o [histórico de schema](./migrations.md).

### Docker

Uma aplicação pode funcionar na máquina do autor porque ali há compilador e bibliotecas de desenvolvimento. O Dockerfile compila o TypeScript no Debian, instala as dependências de execução no Alpine com musl e roda o JavaScript final com o usuário `node`. Isso permite testar a imagem que será distribuída e reduz os pacotes presentes em produção. A equipe ainda precisa atualizar a imagem base, mesmo quando o código da API permanece igual.

A [pesquisa Stack Overflow de 2025](https://survey.stackoverflow.co/2025/technology/) registrou avanço de 17 pontos percentuais no uso de Docker em relação a 2024. Aprender a construir e inspecionar imagens é útil também em equipes que usam outro sistema para coordenar os contêineres em produção.

### Docker Compose

O serviço define o PostgreSQL, as migrations e a API em seu próprio Compose. O frontend inclui essa definição para evitar duas configurações divergentes. Cada projeto mantém dados e credenciais independentes, ao custo de ocupar espaço para dois volumes quando ambos são usados. Em produção a imagem recebe a conexão externamente. Veja os [ambientes](./docker.md).

## Qualidade e documentação

### Biome {#biome}

[Experimente o formatador e investigue uma regra de lint](./biome.md).

O formatador padroniza a apresentação do código. O linter procura padrões problemáticos, como variáveis sem uso. O Biome reúne essas verificações e a organização de imports em uma configuração. Isso reduz o trabalho de sincronizar regras entre ESLint e Prettier. Se precisarmos de um plugin específico do ESLint, vale comparar a cobertura das regras antes de migrar.

- [`pnpm exec biome ci`](https://biomejs.dev/reference/cli/#biome-ci) verifica os arquivos sem corrigi-los. É uma verificação local. Os workflows atuais executam os testes e o Trivy.
- `pnpm run check` executa `biome check --write` e pode editar arquivos. Revise o diff depois.
- `pnpm run format` aplica apenas formatação.

O benefício para produção é indireto. O Biome ajuda a detectar problemas antes da entrega. Ele não roda a cada requisição.

### Husky e validação antes do commit

Um comando de teste manual pode ser esquecido ou validar uma correção que ainda está fora do commit. Escolhemos o Husky para versionar o hook junto da API e ativá-lo durante a instalação local. O Git já oferece hooks, mas cada clone precisaria configurar o caminho por conta própria.

O hook copia o índice e roda os testes afetados. Isso reduz a espera local, mas a análise de imports pode não detectar dependências dinâmicas. O [GitHub Actions](./testes.md#github-actions) executa a suíte completa com PostgreSQL em cada PR. A aprovação de mudanças nos testes continua sendo uma decisão humana. Veja [como conferir o hook e investigar falhas](./testes.md#husky-antes-do-commit).

### Testes nativos do Node

`node:test` organiza os cenários, `assert` compara o resultado com o esperado e `fetch` chama a aplicação por HTTP. Assim podemos testar, por exemplo, se uma rota local desaparece em produção. Testar só a função da rota deixaria de verificar onde ela foi registrada.

`pnpm run test` usa ferramentas que já vêm com o Node. Para os cenários atuais evitamos manter outro executor e uma biblioteca de requisições. Jest ou Vitest merecem avaliação se a equipe precisar de recursos que hoje teria de implementar à mão. Consulte os [testes do serviço](./testes.md).

### Docusaurus

O Swagger mostra como chamar a API. Para explicar por que uma transação precisa da mesma conexão, precisamos de texto, exemplos e links entre assuntos. O Docusaurus transforma esses arquivos Markdown em um site estático com navegação e verifica links no build. Um README seria mais barato para um guia curto. Com vários assuntos, interessa revisar cada explicação junto da mudança no código.

O site tem instalação separada para manter React e as ferramentas de geração fora da imagem da API. `pnpm run docs:build` verifica a geração do site. A equipe ainda precisa revisar se os exemplos correspondem ao comportamento real.

### Bibliotecas do site

Escolhemos [Mermaid no Docusaurus](https://docusaurus.io/docs/markdown-features/diagrams) para o [modelo de dados](./modelagem/modelo-de-dados.md). O tema lê os blocos de texto e desenha as relações no navegador. Isso permite revisar uma alteração de cardinalidade no Git e dispensa um editor no site. O posicionamento fica a cargo do Mermaid. Se o desenho ficar denso, separe as responsabilidades em diagramas menores.

- `@docusaurus/core` fornece os comandos que iniciam o site e geram HTML. `@docusaurus/preset-classic` reúne tema e navegação para evitarmos manter esses recursos separadamente.
- `@mdx-js/react` permite que um guia combine texto com componentes interativos. Para explicações como esta, Markdown simples facilita a revisão.
- `react` define os componentes da interface e `react-dom` os renderiza para a web. São requisitos da solução de documentação escolhida. Uma equipe que só precisa de texto e links pode publicar Markdown diretamente no repositório e dispensar toda essa instalação.

### Comentários temporários de revisão

Uma anotação `@revisao:` aproxima a explicação do trecho que precisa ser conferido. `pnpm run review:list` localiza as notas. Na aprovação ou antes do commit solicitado, a skill orienta a limpeza. Um commit manual não aciona essa limpeza automaticamente. Restrições que continuam importantes para manutenção permanecem no código ou no [guia de revisão](./documentacao.md).

## Convenções de persistência

As tabelas do primeiro quadro usam UUIDs gerados pelo PostgreSQL e o vínculo entre cartões e etiquetas usa uma chave composta. Todas recebem o gatilho de auditoria e suportam exclusão lógica. As chaves estrangeiras impedem exclusões físicas de registros referenciados. [Exemplo completo](./entidades.md).

## Decisões adiadas

- **Modelagem e autenticação.** Ainda precisamos definir identidade, propriedade e autorização de acesso a cada quadro antes de expor dados reais.
- **Publicação e observabilidade externa.** O workflow de testes não publica a API. Não há envio automático para Grafana, Loki ou Databricks neste serviço.
- **Correções da imagem.** O scan está configurado. A triagem de atualizações do sistema base permanece separada. Um alerta não constitui uma exceção aprovada.

Ao mudar uma decisão, identifique o problema, a nova escolha, a consequência para consumidores existentes e o teste que demonstra a mudança. Preserve o motivo da escolha anterior quando ele explicar uma restrição atual.
