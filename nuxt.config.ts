// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',

  modules: ['@nuxt/ui', '@nuxt/eslint', '@nuxtjs/i18n'],

  i18n: {
    // UI language is independent of a recipe's language.
    strategy: 'no_prefix',
    defaultLocale: 'de',
    locales: [
      { code: 'de', language: 'de-DE', name: 'Deutsch', file: 'de.json' },
      { code: 'en', language: 'en-US', name: 'English', file: 'en.json' },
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
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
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
    clientBundle: { scan: true },
    provider: 'none',
  },

  eslint: {
    config: { stylistic: false },
  },
})
