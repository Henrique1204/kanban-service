---
sidebar_label: Helmet
slug: /decisoes/helmet
---

# Helmet e os cabeçalhos de segurança

Imagine que alguém tente carregar uma resposta da API como um arquivo JavaScript. O corpo continua sendo JSON, mas como o navegador sabe que deve recusar a execução? O Express informa o tipo do conteúdo e o Helmet acrescenta `X-Content-Type-Options: nosniff`. Com essa combinação, o navegador bloqueia o uso da resposta como script.

Um [cabeçalho HTTP](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Headers) é uma informação que acompanha a mensagem. No exemplo abaixo, as duas primeiras linhas orientam o navegador. A última contém os dados que a aplicação pediu.

```http
Content-Type: application/json; charset=utf-8
X-Content-Type-Options: nosniff

{"data":{"status":"ok"}}
```

## Por que escolhemos o Helmet?

Poderíamos escrever cada cabeçalho com `res.setHeader` ou configurá-los no proxy que recebe o tráfego. A configuração por rota facilita esquecer respostas de erro. Concentrar tudo no proxy deixaria o acesso direto à API local com uma política diferente. O [Helmet](https://helmet.js.org/) reúne essas regras em um [middleware do Express](https://expressjs.com/pt-br/guide/using-middleware.html), uma função que participa do processamento de cada requisição.

O [guia de segurança do Express](https://expressjs.com/en/advanced/best-practice-security/#use-helmet) recomenda a biblioteca. Para o Kanban, a vantagem é manter uma política comum com uma única exceção explícita para HTTPS. O custo é revisar os padrões da biblioteca ao atualizá-la. Se o proxy também enviar cabeçalhos, confira a resposta pública. Duas políticas de conteúdo podem valer ao mesmo tempo e bloquear recursos legítimos.

## Onde entra no Kanban?

Em `src/App.ts`, o construtor de `App` registra o Helmet depois do logger e antes do health check, do limitador e dos roteadores.

```ts
this.express.use(
  helmet({
    strictTransportSecurity:
      mode === 'production' ? { includeSubDomains: false } : false,
  }),
);
```

Assim, até o health check local, que fica fora da cota, recebe os cabeçalhos. O mesmo vale para respostas 429 do [limitador](./rate-limit.md) e 404 de rotas inexistentes. Na configuração global do Helmet 8.3.1 personalizamos o transporte seguro. O roteador do Swagger também ajusta a política de conteúdo para suas próprias respostas.

A política acompanha a resposta que a contém. O navegador que busca JSON do Kanban não aplica a política desse JSON ao HTML do frontend. Quem serve a página do frontend precisa definir a proteção dela. Na API, o Swagger local é um exemplo de página HTML afetada diretamente.

## Tipo de conteúdo e transporte

### X-Content-Type-Options

`X-Content-Type-Options: nosniff` impede que o navegador aceite uma resposta com tipo incompatível como script ou folha de estilos. Isso depende de o servidor declarar o [tipo MIME](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Guides/MIME_types) correto. Se o CSS do Swagger receber uma página de erro em HTML, o navegador pode recusar o arquivo. Corrija a rota ou o tipo retornado em vez de desativar [nosniff](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options).

### Strict-Transport-Security

Somente em produção enviamos `Strict-Transport-Security: max-age=31536000`. Depois de receber essa instrução por HTTPS válido, o navegador lembra por 365 dias que deve usar HTTPS para aquele host, inclusive se o usuário digitar um endereço HTTP. Cada nova resposta segura com esse campo renova o prazo.

O [HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security) vale para o host inteiro, inclusive caminhos fora de `/api`. Omitimos `includeSubDomains` para não exigir HTTPS de serviços filhos que não controlamos. Omitimos também `preload`. A primeira visita por HTTP ainda precisa de proteção na infraestrutura. O header não instala certificados e o navegador ignora o valor recebido por HTTP simples. Localmente usamos HTTP e deixamos HSTS desligado.

## O que uma página pode carregar?

### Content-Security-Policy

A [política de segurança de conteúdo (CSP)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy) restringe as fontes de código e recursos de uma página. Por exemplo, se alguém conseguir inserir uma tag de script apontando para outro domínio no HTML do Swagger, a política limita a execução. Isso reduz o impacto de [XSS, a injeção de scripts em páginas](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS).

Abaixo está o valor observado, dividido em linhas para leitura. `'self'` representa a [mesma origem](https://developer.mozilla.org/pt-BR/docs/Web/Security/Same-origin_policy), ou seja, mesmo protocolo, host e porta. `'none'` bloqueia todas as fontes daquela diretiva.

```text
default-src 'self';
base-uri 'self';
font-src 'self' https: data:;
form-action 'self';
frame-ancestors 'self';
img-src 'self' data:;
object-src 'none';
script-src 'self';
script-src-attr 'none';
style-src 'self' https: 'unsafe-inline';
upgrade-insecure-requests
```

- **`default-src`** restringe à origem da página os recursos que usam essa regra como padrão quando não há uma diretiva mais específica.
- **`base-uri`** restringe a base usada para resolver links relativos. Isso dificulta desviar esses links para outro site com uma tag `<base>` injetada.
- **`font-src` e `img-src`** permitem fontes e imagens locais ou embutidas em [URLs de dados](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/data). Fontes também podem vir de qualquer endereço HTTPS. Imagens externas não têm essa permissão geral.
- **`form-action`** limita o destino de formulários à própria origem, reduzindo o risco de envio a outro domínio.
- **`frame-ancestors`** limita quem pode incorporar a página em um quadro. Isso dificulta [clickjacking](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Clickjacking), em que uma interface disfarçada induz o usuário a clicar em outra página.
- **`object-src`** bloqueia conteúdo incorporado por `<object>` e `<embed>`. A interface não depende desses recursos.
- **`script-src` e `script-src-attr`** permitem arquivos JavaScript da própria origem e bloqueiam scripts inline e atributos como `onclick`. Um arquivo servido pela própria origem ainda precisa ser confiável.
- **`style-src`** permite estilos locais, externos via HTTPS e escritos diretamente no HTML. `'unsafe-inline'` flexibiliza a proteção para CSS, sem liberar JavaScript inline. É uma concessão de compatibilidade do padrão do Helmet.
- **[`upgrade-insecure-requests`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/upgrade-insecure-requests)** orienta o navegador a tentar HTTPS para recursos inseguros da página. Continua ativa no desenvolvimento mesmo com HSTS desligado. Se algum recurso local tentar HTTPS inesperadamente, confira o console do navegador.

### Como adaptar a política para uma rota

O [Swagger UI](./swagger.md) precisa buscar o contrato JSON no servidor local por HTTP. Em `src/core/docs/DocsRoutes.ts`, aplicamos a política abaixo ao roteador antes de servir a interface e o contrato.

```ts
router.use(
  helmet.contentSecurityPolicy({
    directives: { upgradeInsecureRequests: null, connectSrc: ["'self'"] },
  }),
);
```

O Helmet mantém as demais diretivas padrão. O valor `null` retira `upgrade-insecure-requests` dessas respostas para que o navegador não tente trocar HTTP por HTTPS localmente. [`connect-src 'self'`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src) restringe conexões iniciadas pela página, incluindo a busca do contrato, à própria origem.

Com `pnpm run dev` ativo, compare em PowerShell as políticas devolvidas pelas duas rotas.

```powershell
curl.exe -s -D - -o NUL http://localhost:3001/api/health | Select-String 'Content-Security-Policy'
curl.exe -s -D - -o NUL http://localhost:3001/api/docs/ | Select-String 'Content-Security-Policy'
```

Procure `upgrade-insecure-requests` na primeira e `connect-src 'self'` na segunda. Esse padrão permite adaptar outra página ao recurso que ela precisa carregar sem relaxar a política do serviço inteiro.

## Isolamento entre páginas e privacidade

### Cross-Origin-Opener-Policy

`Cross-Origin-Opener-Policy: same-origin` separa janelas de origens diferentes em grupos de navegação distintos. Isso limita referências entre uma página e a janela que a abriu. Se futuramente uma página da API abrir login externo em uma janela auxiliar, teste a comunicação de retorno antes de mudar a [COOP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy).

### Cross-Origin-Resource-Policy

`Cross-Origin-Resource-Policy: same-origin` limita o uso da resposta por outra origem em carregamentos do tipo `no-cors`, como certas inclusões de imagens. A [CORP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Resource-Policy) ajuda a evitar que terceiros incorporem recursos da API. Para permitir que um frontend de outra origem leia JSON via `fetch`, estude [CORS](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Guides/CORS) separadamente. A API não envia `Cross-Origin-Embedder-Policy` por padrão.

### Origin-Agent-Cluster

`Origin-Agent-Cluster: ?1` pede ao navegador que isole a origem de outras origens do mesmo site ao organizar a execução de JavaScript. `?1` significa verdadeiro. Isso pode reduzir interferências entre páginas de subdomínios distintos. O [pedido de isolamento](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin-Agent-Cluster) não garante um processo exclusivo.

### Referrer-Policy

`Referrer-Policy: no-referrer` evita que o navegador envie o endereço da página de origem no campo `Referer` ao seguir um link ou buscar um recurso a partir dela. Por exemplo, um link externo no Swagger não precisa informar ao destino a URL da documentação. Essa [política de referência](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy) também reduz informações disponíveis para análise de tráfego.

### X-DNS-Prefetch-Control

`X-DNS-Prefetch-Control: off` pede aos navegadores compatíveis que evitem consultar antecipadamente o [DNS](https://developer.mozilla.org/en-US/docs/Glossary/DNS) de links da página. Isso reduz consultas sobre destinos que o usuário talvez nunca visite, ao custo de uma possível espera ao clicar. Veja [resolução antecipada de nomes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-DNS-Prefetch-Control).

## Compatibilidade com clientes antigos

Mantemos os padrões abaixo por compatibilidade. O impacto de alguns é pequeno em navegadores atuais, especialmente para respostas JSON.

- [`X-Frame-Options: SAMEORIGIN`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options) restringe a incorporação da página em frames à mesma origem. Complementa `frame-ancestors` em navegadores antigos.
- [`X-Download-Options: noopen`](https://helmet.js.org/#x-download-options) evita que versões antigas do Internet Explorer ofereçam abertura direta de downloads no contexto do site. Hoje não temos uma rota de download que dependa disso.
- [`X-Permitted-Cross-Domain-Policies: none`](https://helmet.js.org/#x-permitted-cross-domain-policies) impede que clientes legados como Adobe Flash e Acrobat usem arquivos de política para obter acesso entre domínios. O Kanban não precisa conceder esse acesso.
- [`X-XSS-Protection: 0`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-XSS-Protection) **desliga** filtros antigos de XSS que podiam alterar páginas legítimas e introduzir falhas. A defesa moderna envolve tratar dados ao inseri-los em HTML e restringir a execução de scripts com CSP.

## O que fica de fora?

O Helmet remove [`X-Powered-By`](https://helmet.js.org/#x-powered-by), que normalmente anunciaria o Express. Isso reduz a divulgação direta da tecnologia, embora ainda seja possível identificá-la por outros sinais.

`X-Request-Id` vem do [registro de requisições](./logs.md). `RateLimit` e `RateLimit-Policy` vêm do [limitador](./seguranca.md). Um cliente como `curl` pode ignorar as instruções destinadas ao navegador. Por isso o servidor ainda precisa validar entradas, autenticar usuários e verificar se cada pessoa pode acessar o quadro solicitado.

## Como conferir no projeto

Inicie a API com `pnpm run dev`. Em outro terminal PowerShell, consulte uma rota local e uma rota inexistente.

```powershell
curl.exe -i http://localhost:3001/api/health
curl.exe -i http://localhost:3001/api/inexistente
```

Compare o 200 e o 404. Ambos devem conter os 11 cabeçalhos do Helmet descritos acima para desenvolvimento, sem `Strict-Transport-Security` nem `X-Powered-By`. No modo de produção, `/api/health` retorna 404 e o HSTS eleva o total do Helmet para 12. Outros campos da resposta não entram nessa contagem.

Para investigar problemas na interface, abra `/api/docs/` e use a aba **Rede** das ferramentas do navegador. Selecione o documento HTML e confira os cabeçalhos da resposta. No console, uma violação de CSP identifica a diretiva que bloqueou o recurso. Antes de ampliar a permissão, confirme de onde esse recurso deveria vir.
