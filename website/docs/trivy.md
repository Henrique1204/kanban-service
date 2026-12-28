---
sidebar_label: Trivy
slug: /decisoes/trivy
---

# Trivy e a revisão de vulnerabilidades

Considere um cenário em que o `pnpm audit` termina sem alertas e a imagem da API contém uma biblioteca vulnerável do sistema operacional. As duas informações são compatíveis. O pnpm conhece as dependências JavaScript. A imagem também contém o sistema base e arquivos copiados durante o build.

## Por que escolhemos o Trivy?

O [Trivy](https://trivy.dev/latest/docs/) oferece um mesmo comando para examinar arquivos e imagens locais. Podemos repetir a análise pelo Docker sem configurar uma conta de serviço ou uma esteira. O preço dessa escolha é manter a versão do scanner, baixar bases atualizadas e interpretar os resultados. A detecção depende dos formatos suportados e dos avisos disponíveis.

O Trivy também suporta outros alvos e relatórios. No Kanban usamos dois alvos com coberturas diferentes.

- **[Arquivos do projeto](https://trivy.dev/latest/docs/target/filesystem/)**. O scanner `vuln` consulta avisos de dependências identificadas nos lockfiles, inclusive de desenvolvimento. `misconfig` procura configurações inseguras em formatos suportados, como Dockerfile. `secret` procura padrões que sugerem credenciais. O script pula diretórios gerados, como `node_modules` e `dist`.
- **[Imagem de produção](https://trivy.dev/latest/docs/target/container_image/)**. O script constrói a imagem e usa `vuln` e `secret` sobre o artefato exportado. Isso pode revelar pacotes do sistema base ou arquivos que chegaram à imagem. A verificação de configuração do Dockerfile pertence ao primeiro alvo.

## Execute uma análise local

Com o Docker em execução, abra PowerShell na raiz da API. Comece pelo código. Confira o retorno imediatamente após cada comando.

```powershell
pnpm run security:fs
$LASTEXITCODE
```

Se precisar verificar o que seria publicado, execute o segundo alvo. Reserve espaço para a imagem e sua cópia temporária.

```powershell
pnpm run security:image
$LASTEXITCODE
```

`pnpm run security` executa ambos. É uma alternativa a rodar os dois comandos separados. Os códigos abaixo são definidos pelo projeto em `scripts/trivy.mjs` e `scripts/trivy-policy.mjs`.

- **0** indica que a política não encontrou bloqueios após aplicar exceções válidas. Ainda pode haver itens de menor severidade a revisar.
- **1** indica achado HIGH, CRITICAL ou segredo que bloqueia a entrega. Localize o alvo e o pacote ou arquivo afetado.
- **2** indica análise incompleta. Confira Docker, acesso às bases e validade das exceções. Corrija a causa e repita antes de concluir que a análise está limpa.

## Como funciona no GitHub Actions

O workflow `.github/workflows/trivy.yml` executa `kanban-service-trivy` em cada pull request, grupo da fila de merge e push na `main`. Às segundas-feiras às 06h17 UTC, a execução na branch padrão procura avisos publicados desde a última mudança. Depois que o workflow estiver na branch padrão, use **Actions → Segurança da API → Run workflow** para repetir a análise manualmente.

O runner usa Node 24 e Docker. Ele chama `node scripts/trivy.mjs all`, o mesmo comando de `pnpm run security`. O script usa módulos nativos do Node, por isso a instalação de dependências ocorre apenas no build da imagem. O job tem permissão de leitura do conteúdo, descarta as credenciais do checkout e não publica a imagem nem o relatório bruto.

Os códigos 1 e 2 fazem o check falhar. Abra o log do job e identifique se houve um bloqueio de segurança ou uma falha de execução. Para impedir merges enquanto o check estiver vermelho, adicione `kanban-service-trivy` em **Settings → Rules → Rulesets → Require status checks to pass** após a primeira execução. Mantenha também o check de testes.

O [relatório no PR](./testes.md#relatorio-pr) aplica `trivy:ok` quando a análise termina sem bloqueios. Se o check falhar, aplica `trivy:nok` e atualiza o comentário com o motivo. Em caso de bloqueio, mostra as contagens por alvo e até cinco identificadores por alvo. Quando há exceções, considera a última leitura de cada alvo. Valores de segredos não são incluídos.

### Falha de leitura do arquivo da imagem

Se o log indicar `open /api.tar: permission denied`, a análise ficou incompleta (código 2). O Docker pode exportar o arquivo com modo `0600` no Linux. O contêiner sem capacidades extras não consegue ler esse arquivo quando o usuário do scanner difere do proprietário. O script aplica `0644` apenas ao arquivo exportado no Linux, dentro de um diretório temporário privado. O contêiner recebe o arquivo somente para leitura, sem acesso ao socket Docker. O script remove o diretório ao concluir, inclusive em caso de erro. Para repetir a análise, execute `pnpm run security:image`.

## O que mudou na imagem de produção {#comparacao-docker}

O servidor e o migrador iniciam com Node, sem precisar instalar pacotes. Antes, a etapa final herdava o cache do Corepack e as cópias de `tar` do npm e do pnpm. No levantamento de 28/12/2026 UTC, 22 avisos repetidos nas duas cópias e um aviso do `promzard` respondiam por 45 das 56 ocorrências HIGH. O [build em etapas](https://docs.docker.com/build/building/multi-stage/) separa a instalação da execução. A remoção das ferramentas globais do sistema de arquivos final não apaga os bytes das camadas da imagem base. O ambiente de build ainda precisa de atualizações.

### Comparação das bases

A mesma API foi analisada em Linux amd64 com Trivy 0.77.0. O Debian 12.15 sem gerenciadores apresentou 11 HIGH e um CRITICAL do MiniZip antes das exceções. Distroless Node 24 Debian 13 nonroot apresentou um HIGH na glibc. Alpine 3.25.1 apresentou três HIGH ligados a uma única CVE do BusyBox. Com `busybox`, `busybox-binsh` e `ssl_client` passando de `1.38.0-r9` para `1.38.0-r13`, o scanner deixou de registrar achados na imagem Alpine, mesmo sem filtros. O resultado vale para essas imagens e a base de avisos consultada.

### Triagem dos 11 alertas HIGH do Debian

O [rastreador do Debian](https://security-tracker.debian.org/tracker/) indicava sete CVEs em aberto para Bookworm, sem versão corrigida informada. A presença do pacote não comprova que a API acione o caminho vulnerável.

- [glibc](https://security-tracker.debian.org/tracker/CVE-2026-146838) aparece em `libc6` e `libc-bin`. Conversões de caracteres em código nativo podem causar corrupção de memória. Como a biblioteca é compartilhada, a ausência de uma chamada direta no TypeScript não descarta exposição.
- [ncurses](https://security-tracker.debian.org/tracker/CVE-2025-69720) aparece em `libtinfo6`, `ncurses-base` e `ncurses-bin`. O risco envolve processamento de dados de terminal. A API não tem interface de terminal interativa.
- [systemd](https://security-tracker.debian.org/tracker/CVE-2026-16742) aparece em `libsystemd0` e `libudev1`. A falha envolve registros de usuários do serviço `systemd-homed`. Não encontramos esse executável na imagem.
- [dpkg](https://security-tracker.debian.org/tracker/CVE-2026-91094) pode alterar arquivos ao manipular pacotes-fonte com links simbólicos. A API não instala pacotes Debian ao atender requisições.
- [gzip](https://security-tracker.debian.org/tracker/CVE-2026-41992) pode expor memória ao descompactar LZH. Não encontramos chamadas ao utilitário para processar uploads.
- [libacl1](https://security-tracker.debian.org/tracker/CVE-2026-54369) pode seguir links durante mudanças de permissões. O usuário sem privilégios e o sistema de arquivos somente leitura limitam esse risco.
- [perl-base](https://security-tracker.debian.org/tracker/CVE-2026-9538) foi associado a consumo excessivo de recursos em `Archive::Tar`. A busca em `/usr` não encontrou `Tar.pm` e a API não invoca Perl.

### O alerta LOW do Dockerfile

O DS-0026 indica que a imagem não declara `HEALTHCHECK`. O Compose de produção verifica a porta TCP 3001, enquanto o de desenvolvimento consulta `/api/health`. Uma execução com `docker run` sem configuração adicional não herda essas verificações. O alerta continua visível e não bloqueia o check.

## Como interpretar um alerta

Imagine um alerta HIGH na imagem sem correspondente no lockfile. Comece identificando o ecossistema do pacote. Se for um pacote da distribuição Linux, consulte o aviso da distribuição. Ela pode aplicar uma correção mantendo a versão principal antiga. Veja como o Trivy escolhe [fontes de avisos e severidades](https://trivy.dev/latest/docs/scanner/vulnerability/).

Se for um pacote pnpm, siga o caminho até quem o instalou. Para praticar, use Express como exemplo de consulta. Isso não indica uma vulnerabilidade no Express.

```powershell
pnpm explain express
pnpm view express time --json
```

A primeira saída mostra por que o pacote está instalado. A segunda permite consultar a data da versão candidata. Antes de atualizar, confirme o identificador do aviso, a faixa afetada e outros alertas da candidata no [GitHub Advisory Database](https://github.com/advisories) ou no [OSV](https://osv.dev/). Verifique as 168 horas completas, simule a troca em cópia isolada e examine as dependências indiretas. Siga a [política de versões](./dependencias.md) antes de alterar o lockfile.

Se o achado for um possível segredo, não cole o valor no relatório. Verifique a origem em ambiente restrito. Uma credencial real exposta exige revogação ou rotação e avaliação do alcance. Apagar o texto do arquivo não invalida a credencial.

## Como protegemos o projeto durante a leitura

O script fixa a imagem do scanner por [digest](https://docs.docker.com/dhi/core-concepts/digests/), um identificador do conteúdo. Atualiza as bases antes de montar o projeto. Durante a análise, monta as entradas somente para leitura e desativa a rede do scanner. A imagem é exportada para um arquivo temporário para evitar entregar ao scanner o socket de controle do Docker. A saída seleciona metadados e omite o valor de possíveis segredos.

## Quando uma exceção é aceitável?

Comece pela leitura sem supressões. Uma exceção em `.trivyignore.yaml` precisa identificar o aviso e o caminho ou pacote afetado. Registre data, justificativa, evidência, risco residual, mitigação e responsável. Por padrão, limite a validade a um mês de calendário. Uma revisão em 31 de janeiro de 2027 vence em `2027-02-28T00:00:00Z`. Refaça a triagem antes de renovar.

### Histórico do MiniZip no Debian

O [Debian Security Tracker](https://security-tracker.debian.org/tracker/CVE-2023-45853) informa que o zlib de Bookworm não compila o MiniZip afetado. Na imagem, `dpkg -L zlib1g` listou a biblioteca libz e a busca por MiniZip não encontrou arquivos. Remover zlib1g quebraria dependências de dpkg e util-linux.

Na migração para Alpine, retiramos o filtro da CVE-2023-45853 e o prazo excepcional de três meses. O pacote Debian não integra a nova imagem. Uma nova ocorrência exige triagem própria.

Rode `node --test tests/trivy.test.mjs tests/trivy-zlib.test.mjs` para conferir a política local sem Docker. Esses testes verificam o tratamento de resultados e exceções. Para saber o estado atual do serviço, é necessário executar os scanners com as bases atualizadas.
