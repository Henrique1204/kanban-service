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

Comece pela leitura sem supressões. Uma exceção em `.trivyignore.yaml` precisa identificar o aviso e o caminho ou pacote afetado. Registre data, justificativa, evidência, risco residual, mitigação e responsável. Limite a validade a um mês de calendário. Uma revisão em 31 de janeiro de 2027 vence em `2027-02-28T00:00:00Z`. Refaça a triagem antes de renovar.

Rode `node --test tests/trivy.test.mjs` para conferir a política local sem Docker. Esses testes verificam o tratamento de resultados e exceções. Para saber o estado atual do serviço, é necessário executar os scanners com as bases atualizadas.
