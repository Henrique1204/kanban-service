---
name: gerenciar-vulnerabilidades
description: Monitora e corrige vulnerabilidades de dependências pnpm e imagens Docker do Kanban. Use para triagem de CVE, GHSA, Trivy, pnpm audit, atualização de versões, revisão do lockfile e revalidação de ignores.
---

# Monitorar e corrigir vulnerabilidades

Execute a partir da raiz da API. Em pedidos de diagnóstico, reporte os achados sem modificar dependências. Antes de corrigir ou propor uma versão, conclua a triagem.

## Inventário e triagem

1. Confira o diff, a versão do pnpm e os valores efetivos de `pnpm config get minimumReleaseAge` e `pnpm config get saveExact`. Exija 7 dias e versões exatas. Confira se não há `before` ou exclusões sobrepondo a política.
2. Rode `pnpm audit --json` e `pnpm run security:age`. Com Trivy de procedência verificada e base atualizada, examine o projeto com `trivy fs --scanners vuln,misconfig,secret .` e a imagem final com `trivy image <imagem>`. Faça a primeira leitura sem supressões. Não publique segredos, tokens, arquivos de ambiente ou relatórios brutos contendo credenciais. Informe qualquer cobertura indisponível.
3. Para cada achado, identifique aviso, severidade, pacote, versão, ambiente, exposição e caminho com `pnpm explain <pacote>`. Confirme a faixa vulnerável e as versões corrigidas nos avisos do mantenedor, GitHub Advisory Database ou OSV. Diferencie pacote direto, transitivo e pacote do sistema operacional.
4. Consulte `pnpm view <pacote> time --json` e use a data UTC da **versão candidata**, inclusive para transitivas. Exija pelo menos 168 horas completas. Rejeite versões depreciadas, com idade desconhecida ou vulnerabilidade conhecida. Para imagens confira a data e a procedência do digest candidato. Não confie apenas na indicação de versão corrigida de um aviso.
5. Em diretório temporário, copie o manifesto, lockfile e a política pnpm sem credenciais. Simule a alteração com `pnpm add --lockfile-only --ignore-scripts --save-exact <pacote>@<versão>`. Audite a árvore resultante, incluindo dependências de desenvolvimento, confira datas e integridade, scripts novos e mudanças incompatíveis. Verifique todos os avisos da candidata, inclusive os diferentes do original. Se dados faltarem, mantenha a decisão pendente.

## Correção

- Prefira o menor ajuste compatível que resolva o aviso. Para dependências transitivas, priorize atualizar o pacote pai. Preserve as faixas declaradas por terceiros no lockfile. Não execute `pnpm audit fix --force` nem remova a quarentena para viabilizar uma atualização.
- Sem versão elegível, documente a mitigação e a primeira data de nova análise. Não crie um ignore automaticamente. Para imagens, examine o artefato reconstruído antes de recomendar publicação.
- Mantenha versões literais em todas as dependências diretas, sem operadores, curingas ou tags. Atualize manifesto e lockfile juntos. Confirme com `pnpm run security:age`, `pnpm install --frozen-lockfile`, `pnpm list --depth Infinity`, `pnpm exec biome ci`, `pnpm run build` e `pnpm run test`. Repita os scans relevantes e compare com o inventário inicial.

## Exceções temporárias

Revise as exceções em toda execução. Para Trivy, use `.trivyignore.yaml` explicitamente com `--ignorefile .trivyignore.yaml`. Limite cada entrada ao aviso e ao recurso afetado com `id` e `paths` ou `purls`. Registre em `statement` a data da análise, o motivo concreto, a evidência, o risco residual, a mitigação e o responsável. Sem justificativa clara, recuse a supressão.

Use `pnpm run security` para verificar os dois alvos com a imagem fixada no projeto. Os comandos `pnpm run security:fs` e `pnpm run security:image` permitem verificá-los separadamente. O código 1 sinaliza bloqueios e 2 indica falha de execução.

Escreva `.trivyignore.yaml` no subconjunto JSON de YAML. Inicie `statement` com a data da revisão em YYYY-MM-DD seguida de espaço e justificativa. Defina `expired_at` em YYYY-MM-DDT00:00:00Z para **um mês de calendário** após a análise, usando o último dia do mês de destino quando necessário. Uma revisão de 31 de janeiro de 2027 vence em 28 de fevereiro de 2027. Aplique o mesmo prazo em qualquer outra ferramenta. Remova ignores vencidos ou incompletos antes de considerar o resultado filtrado. Refaça a triagem antes de qualquer renovação, registre as novas evidências e retire a exceção quando a causa desaparecer. Não use ignores para contornar os sete dias.

Relate versões antes e depois, data de publicação, avisos consultados, testes executados, riscos pendentes e datas de revalidação. Separe falha de consulta de ausência de vulnerabilidades conhecidas.
