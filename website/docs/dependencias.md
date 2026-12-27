# Dependências e Trivy

## Decida antes de instalar

`pnpm-workspace.yaml` e `website/pnpm-workspace.yaml` usam `saveExact: true` e `minimumReleaseAge: 10080`. A primeira opção grava a versão literal. A segunda restringe novas resoluções por idade. O lockfile registra a árvore efetivamente instalada, inclusive dependências indiretas. Os intervalos publicados por terceiros continuam visíveis nos metadados de seus pacotes.

```sh
pnpm config get minimumReleaseAge
pnpm config get saveExact
pnpm audit
pnpm run security:age
pnpm --dir website audit
pnpm --dir website run security:age
```

O script `scripts/check-release-age.mjs` compara manifesto e lockfile e agrupa versões por pacote antes de consultar o registro público. Ele falha se não conseguir verificar uma data. Uma indisponibilidade do registro deixa a análise pendente.

Para reutilizar a política, mantenha uma configuração por raiz pnpm. Em uma pasta descartável, copie o manifesto, lockfile e a política sem tokens. Consulte `pnpm view nome time --json`, confirme 168 horas completas e confronte a candidata com os avisos publicados. Simule com `pnpm add --lockfile-only --ignore-scripts --save-exact nome@versão`. Só aplique após conferir a árvore, inclusive scripts e incompatibilidades. Não use correções forçadas para contornar a quarentena.

## Fontes e imagem final

`pnpm audit` consulta avisos do ecossistema npm. O Trivy também examina pacotes do sistema, arquivos de configuração e indícios de segredos. Uma auditoria pnpm limpa não garante a aprovação da imagem.

```sh
pnpm run security:fs
pnpm run security:image
pnpm run security
```

`scripts/trivy.mjs` referencia a imagem do scanner por digest. A atualização da base ocorre sem montar o projeto. As leituras usam entradas somente para leitura e rede desativada. A imagem de produção é exportada para um tar temporário para que o scanner não precise do socket do Docker. Reserve espaço em disco para essa exportação.

O script `scripts/trivy-policy.mjs` seleciona metadados e omite o valor de segredos detectados. O retorno 0 sinaliza ausência de bloqueios, 1 representa HIGH, CRITICAL ou segredo e 2 indica análise incompleta. Investigue a causa de um código 2 antes de confiar no relatório.

## Exceções com data de revisão

Comece sem supressões. Correlacione o pacote, a origem e o aviso com `pnpm explain` ou o rastreador da distribuição. A skill `gerenciar-vulnerabilidades` detalha o fluxo. Um alerta do pacote fonte pode exigir verificar se o binário afetado está na imagem.

`.trivyignore.yaml` aceita JSON, um subconjunto de YAML. Cada entrada tem `id`, escopo específico em `paths` ou `purls`, e `statement` iniciado pela data UTC, seguido de justificativa, evidência, risco, mitigação e responsável. Use `expired_at` à meia-noite UTC de um mês de calendário depois. Uma revisão de 31 de janeiro de 2027 vence em `2027-02-28T00:00:00Z`.

O validador confere formato e prazo. A análise humana avalia a justificativa. Não renove automaticamente uma exceção. Verifique o comportamento sem Docker com `node --test tests/trivy.test.mjs`.

## Scripts de instalação

O `tsx` usa o esbuild para transformar TypeScript em JavaScript no desenvolvimento e nos testes. A API permite o `postinstall` apenas de `esbuild@0.28.2`. Ele verifica a versão do binário da plataforma e pode tentar baixá-lo se faltar. Mantenha as dependências opcionais instaladas. O `@scarf/scarf` chega pela interface do Swagger e envia métricas de instalação dispensáveis. Seu script fica bloqueado. Uma permissão negada não remove o pacote.

Para aprovar outra versão, confira a data de publicação, os alertas, o código do instalador e as assinaturas e hashes do pacote e dos binários. Simule a instalação sem scripts antes de atualizar `allowBuilds`. A API e o site têm lockfiles independentes. Instale a API antes de executar `pnpm --dir website run security:age`, pois o verificador compartilhado usa o leitor YAML da API. Consulte a [configuração do pnpm](https://pnpm.io/settings).
