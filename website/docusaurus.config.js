/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Kanban Service',
  tagline: 'Decisões técnicas da API',
  url: 'http://localhost:3100',
  baseUrl: '/',
  onBrokenLinks: 'throw',
  markdown: { mermaid: true },
  themes: ['@docusaurus/theme-mermaid'],
  i18n: { defaultLocale: 'pt-BR', locales: ['pt-BR'] },
  presets: [
    [
      'classic',
      {
        docs: { routeBasePath: '/', sidebarPath: './sidebars.js' },
        blog: false,
        pages: false,
        theme: { customCss: './src/css/kanban.css' },
      },
    ],
  ],
  themeConfig: {
    mermaid: { theme: { light: 'neutral', dark: 'dark' } },
    navbar: {
      title: 'Kanban Service',
      items: [
        { to: '/arquitetura', label: 'Arquitetura' },
        { to: '/banco', label: 'Banco de dados' },
        { to: '/modelagem', label: 'Modelagem' },
        { to: '/decisoes', label: 'Decisões', position: 'right' },
      ],
    },
    colorMode: { respectPrefersColorScheme: true },
  },
};

export default config;
