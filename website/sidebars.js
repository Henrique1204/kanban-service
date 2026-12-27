export default {
  guia: [
    'inicio',
    {
      type: 'category',
      label: 'Registro de decisões',
      link: { type: 'doc', id: 'decisoes' },
      collapsed: false,
      items: [
        'helmet',
        'rate-limit',
        'zod',
        'pino',
        'biome',
        'swagger',
        'trivy',
      ],
    },
    {
      type: 'category',
      label: 'Aplicação',
      collapsed: false,
      items: ['arquitetura', 'contratos', 'seguranca', 'logs'],
    },
    {
      type: 'category',
      label: 'Modelagem',
      items: ['modelagem/modelo-de-dados'],
    },
    {
      type: 'category',
      label: 'Persistência',
      collapsed: false,
      items: ['banco', 'migrations', 'entidades'],
    },
    {
      type: 'category',
      label: 'Operação',
      collapsed: false,
      items: ['docker', 'dependencias', 'testes', 'documentacao'],
    },
  ],
};
