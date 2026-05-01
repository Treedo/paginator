import { defineConfig } from 'vitepress';

/**
 * VitePress конфіг для сайту https://paginatorika.dev.
 *
 * Структура:
 *  - /guide/*     — getting started + концепти
 *  - /api/*       — посилання на API кожного пакету
 *  - /recipes/*   — рецепти (RLS, multi-tenant, експорт, тощо)
 *  - /migration   — гайд для тих, хто з react-table / ag-grid
 *  - /benchmarks  — keyset vs offset (10M рядків)
 */
export default defineConfig({
  title: 'paginatorika',
  description:
    'Динамічні таблиці над довільним PostgreSQL запитом — keyset, live, headless.',
  lang: 'uk-UA',
  cleanUrls: true,
  lastUpdated: true,
  ignoreDeadLinks: true,
  head: [
    ['link', { rel: 'icon', href: '/favicon.svg' }],
    ['meta', { name: 'theme-color', content: '#2563eb' }],
  ],
  themeConfig: {
    siteTitle: '🪄 paginatorika',
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'API', link: '/api/' },
      { text: 'Recipes', link: '/recipes/' },
      { text: 'Migration', link: '/migration' },
      { text: 'Benchmarks', link: '/benchmarks' },
      {
        text: 'v1.0.0',
        items: [
          { text: 'Changelog', link: 'https://github.com/Treedo/paginatorika/releases' },
          { text: 'Storybook', link: 'https://storybook.paginatorika.dev' },
        ],
      },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Початок',
          items: [
            { text: 'Що таке paginatorika', link: '/guide/' },
            { text: 'Швидкий старт', link: '/guide/getting-started' },
            { text: 'Концепти', link: '/guide/concepts' },
            { text: 'Архітектура', link: '/guide/architecture' },
          ],
        },
        {
          text: 'Сервер',
          items: [
            { text: 'Реєстрація запитів', link: '/guide/server-register' },
            { text: 'Keyset-пагінація', link: '/guide/server-keyset' },
            { text: 'Фільтри', link: '/guide/server-filters' },
            { text: 'Пошук', link: '/guide/server-search' },
            { text: 'Live-канал', link: '/guide/server-live' },
            { text: 'Index Advisor', link: '/guide/server-advisor' },
            { text: 'Безпека', link: '/guide/security' },
          ],
        },
        {
          text: 'Клієнт',
          items: [
            { text: 'PaginatorikaClient', link: '/guide/client' },
            { text: 'React хуки', link: '/guide/react' },
            { text: 'DataGrid UI', link: '/guide/ui-datagrid' },
            { text: 'Темізація', link: '/guide/ui-theming' },
          ],
        },
      ],
      '/api/': [
        {
          text: 'API Reference',
          items: [
            { text: 'Огляд', link: '/api/' },
            { text: '@paginatorika/core', link: '/api/core' },
            { text: '@paginatorika/server', link: '/api/server' },
            { text: '@paginatorika/client', link: '/api/client' },
            { text: '@paginatorika/react', link: '/api/react' },
            { text: '@paginatorika/ui', link: '/api/ui' },
          ],
        },
      ],
      '/recipes/': [
        {
          text: 'Рецепти',
          items: [
            { text: 'Огляд', link: '/recipes/' },
            { text: 'PostgreSQL RLS', link: '/recipes/rls' },
            { text: 'Multi-tenant', link: '/recipes/multi-tenant' },
            { text: 'Експорт у CSV/XLSX', link: '/recipes/export' },
            { text: 'URL state', link: '/recipes/url-state' },
            { text: 'Server-side aggregations', link: '/recipes/aggregations' },
            { text: 'Деплой на edge (Hono)', link: '/recipes/edge' },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/Treedo/paginatorika' },
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2025-present paginatorika contributors',
    },
    search: {
      provider: 'local',
    },
    editLink: {
      pattern: 'https://github.com/Treedo/paginatorika/edit/main/docs/:path',
    },
  },
});
