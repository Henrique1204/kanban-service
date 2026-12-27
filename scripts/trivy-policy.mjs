const categories = ['vulnerabilities', 'misconfigurations', 'secrets'];

export function nextMonth(date) {
  const result = new Date(`${date}T00:00:00Z`);
  if (result.toISOString().slice(0, 10) !== date)
    throw new Error('Data de revisão inválida');
  const day = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + 2, 0);
  result.setUTCDate(Math.min(day, result.getUTCDate()));
  return result.toISOString().slice(0, 10);
}

export function validateIgnores(
  config,
  today = new Date().toISOString().slice(0, 10),
) {
  if (!config || Array.isArray(config) || typeof config !== 'object') {
    throw new Error('Arquivo de exceções inválido');
  }
  let count = 0;
  for (const [category, entries] of Object.entries(config)) {
    if (!categories.includes(category) || !Array.isArray(entries)) {
      throw new Error('Categoria de exceções inválida');
    }
    for (const entry of entries) {
      const { id, paths, purls, statement, expired_at: expiry } = entry;
      const scope = paths ?? purls;
      if (
        !id?.trim() ||
        !Array.isArray(scope) ||
        !scope.length ||
        scope.some((value) => !value.trim() || /[*?]/.test(value)) ||
        (paths && purls) ||
        (purls && category !== 'vulnerabilities')
      ) {
        throw new Error('Toda exceção exige ID e escopo específico');
      }
      const reviewed = statement?.match(/^(\d{4}-\d{2}-\d{2})\s+\S/)?.[1];
      if (!reviewed || statement.trim().length < 30) {
        throw new Error(`Justificativa ausente ou incompleta para ${id}`);
      }
      if (
        reviewed > today ||
        `${nextMonth(reviewed)}T00:00:00Z` !== expiry ||
        expiry.slice(0, 10) <= today
      ) {
        throw new Error(`Revalide a exceção de ${id} e seu prazo de um mês`);
      }
      count++;
    }
  }
  return count;
}

export function summarize(report) {
  if (report.SchemaVersion !== 2 || !report.ArtifactName)
    throw new Error('Relatório Trivy inválido');
  const findings = [];
  for (const result of report.Results ?? []) {
    for (const item of result.Vulnerabilities ?? []) {
      findings.push([
        item.Severity,
        item.VulnerabilityID,
        item.PkgName,
        item.InstalledVersion,
        item.FixedVersion,
      ]);
    }
    for (const item of result.Misconfigurations ?? []) {
      if (item.Status === 'FAIL')
        findings.push([item.Severity, item.ID, result.Target]);
    }
    for (const item of result.Secrets ?? []) {
      findings.push(['SECRET', item.RuleID, result.Target, item.StartLine]);
    }
  }
  const blocked = findings.some(([severity]) =>
    ['SECRET', 'HIGH', 'CRITICAL'].includes(severity),
  );
  return { findings, blocked };
}
