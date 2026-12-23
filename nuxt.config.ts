// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  ssr: false,
  runtimeConfig: {
    public: {
      API_URL: process.env.API_URL,
      // Read by plugins/sentry.ts. Declaring them here (even with an empty
      // default) is required for Nuxt to expose them on $config.public at
      // all: an undeclared key isn't just "unset", it's absent from the
      // typed config object entirely, so Sentry.init() previously always
      // ran with `dsn: undefined` (silently disabling error reporting) no
      // matter what the deploy environment actually set.
      SENTRY_DSN: process.env.SENTRY_DSN || '',
      APP_ENV: process.env.APP_ENV || 'development',
      // Share of page loads Sentry traces, 0..1. Empty = 0.1 when
      // APP_ENV=production, 1.0 elsewhere (composables/utils/sentrySampling.ts).
      SENTRY_TRACES_SAMPLE_RATE: process.env.SENTRY_TRACES_SAMPLE_RATE || '',
    },
  },

  components: {
    dirs: [
      '~/components',
    ],
  },

  imports: {
    dirs: ['stores', 'composables/**'],
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'th',
      },
      meta: [
        {
          name: 'viewport',
          // No maximum-scale: it would block pinch zoom. global.css keeps
          // iOS from zooming into a focused field instead.
          content: 'width=device-width, initial-scale=1',
        },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      ],
    },
  },

  modules: [
    '@pinia/nuxt',
    '@nuxt/ui',
    '@nuxt/test-utils/module',
    '@nuxt/eslint',
    '@nuxtjs/i18n',
  ],

  // Icons are served from this app's own Nitro server (`/api/_nuxt_icon`)
  // out of the locally installed `@iconify-json/material-symbols` package;
  // never fetched from api.iconify.design at runtime. Icons statically
  // referenced in components are additionally inlined into the client
  // bundle (`clientBundle.scan`), so most never hit the network at all.
  // Nuxt UI's built-in icons are remapped to Material Symbols in
  // app.config.ts (`ui.icons`), so no Lucide collection is needed.
  icon: {
    provider: 'server',
    serverBundle: {
      collections: ['material-symbols'],
    },
    fallbackToApi: false,
    clientBundle: {
      scan: {
        globInclude: ['components/**/*.vue', 'pages/**/*.vue', 'layouts/**/*.vue', 'app.vue', 'app.config.ts', 'constants/**/*.ts'],
      },
      sizeLimitKb: 512,
    },
  },

  // Light-only app (the forced-contrast rules in global.css assume it). With
  // the color-mode module on, a stored 'dark'/'system' preference (or the
  // OS setting via 'system') could still put `.dark` on <html> and flip every
  // Nuxt UI token. Turning Nuxt UI's colorMode integration off means the
  // module is never registered, so nothing can ever add `.dark`.
  ui: {
    colorMode: false,
    // Nuxt UI's six default colour aliases plus `purple` (mapped to
    // Tailwind's violet in app.config.ts); the Lead status "Contacted"
    // badge. Listing colors replaces the default set, so keep all six.
    theme: {
      colors: ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'purple'],
    },
  },

  css: [
    'assets/styles/global.css',
    'assets/styles/typography.css',
  ],

  build: {
    transpile: ['@vee-validate/rules'],
  },

  // Claude Code keeps agent git worktrees in .claude/worktrees: full copies
  // of the repo, node_modules included (~70k files each). Watching them made
  // `pnpm dev` crash in a loop with "EMFILE: too many open files, watch", so
  // neither Nuxt's watcher nor Vite's looks inside .claude.
  ignore: ['.claude/**'],

  vite: {
    plugins: [],
    server: {
      watch: { ignored: ['**/.claude/**'] },
    },
  },

  pinia: {
    storesDirs: ['./stores/**'],
  },

  i18n: {
    restructureDir: '.',
    baseUrl: process.env.NUXT_PUBLIC_SITE_URL,
    defaultLocale: 'th',
    // No route in this app is locale-prefixed (no `/en/...` links/menus
    // anywhere); without an explicit strategy, `@nuxtjs/i18n` defaults to
    // `prefix_except_default`, whose global route middleware re-derives the
    // active locale from the (always-unprefixed) URL on every navigation,
    // silently resetting a manually-switched locale back to `defaultLocale`
    // on the very next page change. `no_prefix` skips that route-based
    // detection entirely, so the locale set via `setLocale()` (see
    // components/SwitchLang.vue) actually persists across navigation.
    strategy: 'no_prefix',
    locales: [
      {
        code: 'en',
        language: 'en-US',
      },
      {
        code: 'th',
        language: 'th-TH',
      },
    ],
  },

  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: '2025-03-05',
})
