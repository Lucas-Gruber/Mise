// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',

  modules: ['@nuxt/ui', '@nuxt/eslint', '@nuxtjs/i18n', '@vueuse/nuxt', '@vite-pwa/nuxt'],

  pwa: {
    // Updates are only applied after explicit user confirmation (see usePwaUpdate).
    registerType: 'prompt',
    injectRegister: false,
    manifest: {
      id: '/',
      name: 'Mise',
      short_name: 'Mise',
      description:
        'Personal recipe library with collaborative cookbooks, structured recipes, PWA support and MCP integration',
      lang: 'de',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'any',
      background_color: '#F8F7F2',
      theme_color: '#F8F7F2',
      categories: ['food', 'lifestyle'],
      icons: [
        { src: '/icons/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
        { src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: '/icons/maskable-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'maskable',
        },
        {
          src: '/icons/maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    generateSW: {
      // SSR app: no app-shell fallback. The generated NavigationRoute is disabled via the deny
      // list, so navigations are handled by the network-first rule below and fall back to the
      // cached page or the static offline page (precached as "offline" due to clean URLs).
      navigateFallback: '/offline',
      navigateFallbackDenylist: [/./],
      globPatterns: ['**/*.{js,css,woff2,svg,png,ico}', 'offline.html'],
      cleanupOutdatedCaches: true,
      runtimeCaching: [
        {
          urlPattern: ({ request, url }) =>
            request.mode === 'navigate' &&
            !url.pathname.startsWith('/api/') &&
            !url.pathname.startsWith('/mcp'),
          handler: 'NetworkFirst',
          options: {
            cacheName: 'mise-pages',
            // Query parameters (filters, resume flags) must not hide a cached page when offline.
            matchOptions: { ignoreSearch: true },
            networkTimeoutSeconds: 4,
            expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
            precacheFallback: { fallbackURL: 'offline' },
          },
        },
        {
          // Recipe and cookbook data for offline use: in-app navigation loads data from the API,
          // so it needs these responses too (network first, cache as fallback). Same prefix as the
          // page cache, so signing out clears it.
          urlPattern: ({ url, request }) =>
            request.method === 'GET' &&
            /^\/api\/v1\/(recipes|cookbooks|categories)(\/|$)/.test(url.pathname),
          handler: 'NetworkFirst',
          options: {
            cacheName: 'mise-pages-api',
            networkTimeoutSeconds: 4,
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 1000, maxAgeSeconds: 60 * 60 * 24 * 30 },
          },
        },
        {
          // Recipe images for offline use (cooking mode). Media ids are immutable, so cached
          // renditions never go stale. The "mise-pages" prefix makes logout clear this cache.
          urlPattern: ({ url, request }) =>
            request.method === 'GET' && url.pathname.startsWith('/api/v1/media/'),
          handler: 'CacheFirst',
          options: {
            cacheName: 'mise-pages-media',
            cacheableResponse: { statuses: [200] },
            expiration: {
              maxEntries: 400,
              maxAgeSeconds: 60 * 60 * 24 * 30,
              purgeOnQuotaError: true,
            },
          },
        },
      ],
    },
    client: { installPrompt: false, periodicSyncForUpdates: 60 * 60 },
    devOptions: { enabled: false },
  },

  i18n: {
    // UI language is independent of a recipe's language.
    strategy: 'no_prefix',
    defaultLocale: 'de',
    locales: [
      {
        code: 'de',
        language: 'de-DE',
        name: 'Deutsch',
        files: [
          'de.json',
          'recipe.de.json',
          'editor.de.json',
          'cooking.de.json',
          'shopping.de.json',
          'media.de.json',
        ],
      },
      {
        code: 'en',
        language: 'en-US',
        name: 'English',
        files: [
          'en.json',
          'recipe.en.json',
          'editor.en.json',
          'cooking.en.json',
          'shopping.en.json',
          'media.en.json',
        ],
      },
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'mise-locale',
      redirectOn: 'no prefix',
      fallbackLocale: 'en',
    },
  },

  css: ['~/assets/css/main.css'],

  devtools: { enabled: true },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  app: {
    head: {
      htmlAttrs: { lang: 'de' },
      title: 'Mise',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        {
          name: 'description',
          content:
            'Personal recipe library with collaborative cookbooks, structured recipes, PWA support and MCP integration',
        },
        { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#F8F7F2' },
        { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#171B18' },
      ],
      script: [
        {
          // Apply stored font size / reduced motion before first paint (no layout jump).
          key: 'mise-appearance-boot',
          tagPosition: 'head',
          innerHTML:
            "try{var a=JSON.parse(localStorage.getItem('mise-appearance')||'{}'),h=document.documentElement;if(['xs','sm','md','lg','xl'].indexOf(a.fontSize)>-1)h.dataset.fontSize=a.fontSize;if(a.reducedMotion===true)h.dataset.reducedMotion='true'}catch(e){}",
        },
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },

  nitro: {
    hooks: {
      // Ship SQL migrations and the standalone CLIs with the server bundle:
      // .output/server/{migrations/, migrate.ts, admin.ts}
      async compiled(nitro) {
        const { cp, copyFile } = await import('node:fs/promises')
        const { join } = await import('node:path')
        const root = nitro.options.rootDir
        const out = nitro.options.output.serverDir
        await cp(join(root, 'server/db/migrations'), join(out, 'migrations'), { recursive: true })
        await copyFile(join(root, 'server/db/migrate.ts'), join(out, 'migrate.ts'))
        await copyFile(join(root, 'server/cli/admin.ts'), join(out, 'admin.ts'))
      },
    },
  },

  routeRules: {
    // The PWA precaches the static offline page under its clean URL.
    '/offline': { proxy: '/offline.html' },
  },

  ui: {
    // Fonts are bundled locally (see assets/css/main.css); never load from external CDNs.
    fonts: false,
  },

  colorMode: {
    // Light, Dark and System only. System is the default on first start.
    preference: 'system',
    fallback: 'light',
    classSuffix: '',
    storageKey: 'mise-color-mode',
  },

  icon: {
    // Serve Lucide icons from the locally installed collection, no remote icon API.
    serverBundle: { collections: ['lucide'] },
    clientBundle: {
      scan: {
        globInclude: ['app/**/*.{vue,ts}', 'shared/**/*.ts'],
        globExclude: ['node_modules', '.nuxt'],
      },
    },
    provider: 'none',
  },

  eslint: {
    config: { stylistic: false },
  },
})
