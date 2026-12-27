# Documentação e revisão

## Duas perguntas, dois pontos de consulta

Para saber qual requisição enviar, abra o [Swagger local](http://localhost:3001/api/docs/). Para entender por que a rota existe, como ela chega ao PostgreSQL ou quais testes protegem seu comportamento, mantenha o guia no Docusaurus.

O site está em `website/` com manifesto, lockfile e política pnpm próprios. Rodar a API não requer React nem o empacotador da documentação. O conteúdo fica versionado junto ao serviço e pode ser revisado no mesmo diff da alteração.

## Execute e valide

```sh
pnpm run docs:setup
pnpm run docs:dev
```

Abra [127.0.0.1:3100](http://127.0.0.1:3100/). A API pode ficar desligada durante a leitura. Para validar os links internos e gerar HTML, execute `pnpm run docs:build`. Para pré-visualizar a saída estática, pare o servidor de desenvolvimento e rode `pnpm --dir website run serve`. Publicação é uma decisão separada. Ajuste `url` e `baseUrl` antes de usar outro domínio ou caminho.

## Entenda a montagem

- `@docusaurus/core` fornece a CLI e a geração estática. O preset `@docusaurus/preset-classic` reúne o tema, a navegação e a leitura dos guias. Blog e páginas independentes estão desativados. O índice de documentação ocupa a raiz.
- `@mdx-js/react` conecta o conteúdo MDX ao React. `react` e `react-dom` renderizam e tornam a página interativa no navegador. Para exemplos comuns, mantenha Markdown e blocos de código. Só adicione componentes quando a interação ajudar a explicar o comportamento.
- `docusaurus.config.js` define idioma, URLs e menu. `sidebars.js` agrupa os documentos em ordem de leitura. `src/css/kanban.css` ajusta tipografia e contraste em temas claro e escuro.
- O campo `overrides` do manifesto fixa versões transitivas corrigidas de `css-what`, `serialize-javascript`, `tinypool`, `uuid` e `websocket-driver`. Elas foram escolhidas após a auditoria do conjunto inicial. Reavalie cada fixação ao atualizar o Docusaurus. Teste o servidor local e o build estático, pois algumas versões atravessam limites de compatibilidade dos pacotes pais.

## Atualize a documentação junto com a mudança

Para alterar o [modelo de dados](./modelagem/modelo-de-dados.md), peça a mudança pelo chat. A skill `manter-modelagem` orienta a edição dos blocos `mermaid` em `website/docs/modelagem/modelo-de-dados.md`. O menu aponta para `/modelagem`. A página é somente para leitura e dispensa dados salvos no navegador. O desenho original em SVG fica como referência histórica.

Após instalar o tema pela primeira vez, execute `pnpm run docs:setup` e reinicie `pnpm run docs:dev`. Para reutilizar em outro guia, crie um bloco de código com a linguagem `mermaid`, comece por `erDiagram` e declare os vínculos. Confira o resultado no navegador nos dois temas. O build por si só não valida todos os detalhes da renderização.

Sempre que mudar algo documentado, atualize os guias na mesma entrega. Essa regra está em `AGENTS.md`, na raiz do serviço. Procure pelo nome antigo e pelo comportamento anterior no README, nos guias e nos exemplos. Se mudar um contrato HTTP, confira também a especificação OpenAPI e as respostas reais da API.

Por exemplo, quem prepara só a API usa [`pnpm run setup:dev`](./decisoes.md#pnpm-ci). O comando `pnpm setup:dev` no projeto pai prepara outro ambiente, com volume próprio. Se o comando de instalação mudar, revise tanto os [primeiros passos](./inicio.md) quanto o registro de decisões e o README.

Teste os comandos afetados e execute `pnpm run docs:build`. O build detecta links internos quebrados, mas um comando antigo ainda pode gerar uma página válida.

## Dependências dos diagramas

O tema `@docusaurus/theme-mermaid` acompanha a versão do Docusaurus. Em `website/docusaurus.config.js`, `markdown.mermaid` habilita os blocos e `themeConfig.mermaid` escolhe as cores para cada tema. As dependências ficam restritas ao site.

A auditoria durante a adoção do tema identificou avisos nas versões de `domutils` e `parse5` que o site já usava. Fixamos as transitivas em `4.1.2` e `8.1.1`, respectivamente, por meio de `overrides`. Reavalie essas duas exceções de resolução nas próximas atualizações. A troca de versão principal pede verificação do build, da navegação e da renderização dos diagramas.

O build também precisou resolver `@mermaid-js/layout-elk`, uma extensão de posicionamento de diagramas que o tema referencia. Mantemos a versão compatível com o tema e fixamos a dependência transitiva `katex` em `0.19.1` após a auditoria. Os diagramas de dados usam o posicionamento padrão e não exigem configuração de ELK por página.

## Acrescente uma decisão

Crie `website/docs/assunto.md`, inclua o ID `assunto` na barra lateral e vincule o guia ao [registro de decisões](./decisoes.md). Para reutilizar essa estrutura em outro serviço, substitua os títulos, defina os caminhos de origem e siga este roteiro.

1. Dedique uma entrada a cada biblioteca no registro. Explique o problema em linguagem simples e o que aconteceria se a removêssemos.
   Mostre um cenário de produção, inclusive quando o ganho ocorrer só durante o desenvolvimento. Compare com uma alternativa e indique quando reconsiderar. Separe evidência de adoção, orientação oficial e avaliação da equipe. Cite a fonte e o ano de pesquisas.
2. Registre o motivo da escolha e o custo que ela introduz.
3. Mostre o ponto de entrada, o caminho dos dados e o tratamento de falhas.
4. Dê um exemplo que outro projeto possa adaptar. Identifique claramente exemplos hipotéticos.
5. Indique um comando de verificação e o resultado esperado. Confira se o exemplo não inclui credenciais.

## O que permanece depois da revisão

Antes de limpar notas em testes, siga a [política de aprovação humana](./testes.md#quando-o-teste-falhar). Se um teste protegido não tiver autorização, faça a limpeza seletiva apenas nos outros arquivos. Apresente qualquer alteração de teste para nova aprovação antes do commit.

A skill `comentar-para-revisao` orienta a criação de notas com `@revisao:` nos pontos que exigem contexto. Os comentários permanentes continuam explicando restrições duradouras. O guia guarda as decisões e os exemplos de integração.

Use `pnpm run review:list` durante a revisão. Na aprovação do código ou antes de um commit solicitado ao agente, remova as notas com `pnpm run review:clean`. Para aprovação parcial, use `pnpm run review:clean src/server.ts`. Verifique o diff e rode os testes novamente. O comando age na cópia de trabalho. Um commit manual usa o índice do Git, então prepare as alterações depois da limpeza.
