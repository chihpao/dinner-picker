const mount = process.env.DINNER_MOUNT === 'cloudflare' ? '/dinnerpicker/' : '/dinner-picker/'

export default defineNuxtConfig({
  ssr: false,
  compatibilityDate: '2024-04-03',
  devtools: { enabled: true },
  experimental: {
    payloadExtraction: false,
    appManifest: false,
  },

  devServer: {
    port: 4211,
  },

  css: ['~/assets/css/main.css'],

  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  },

  app: {
    baseURL: mount,
    buildAssetsDir: 'assets',
    head: {
      title: '孜保吃晚餐',
      link: [
        { rel: 'icon', type: 'image/png', href: mount + 'favicon.png' },
        { rel: 'manifest', href: mount + 'manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: mount + 'pwa-512x512.png' },
        { rel: 'mask-icon', href: mount + 'safari-pinned-tab.svg', color: '#FFFFFF' }
      ],
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0A0A0F' }
      ]
    },
    pageTransition: { name: 'page', mode: 'out-in' }
  },
  nitro: {
    preset: 'github-pages'
  },

  modules: [
    '@vite-pwa/nuxt',
    '@pinia/nuxt'
  ],

  pwa: {
    strategies: 'generateSW',
    registerType: 'autoUpdate',
    manifest: {
      name: '孜保吃晚餐',
      short_name: '晚餐',
      description: '一個幫助你決定晚餐的應用',
      theme_color: '#0A0A0F',
      background_color: '#05020A',
      display: 'standalone',
      id: mount,
      start_url: mount,
      icons: [
        {
          src: 'pwa-64x64.png',
          sizes: '64x64',
          type: 'image/png'
        },
        {
          src: 'pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: 'pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png'
        },
        {
          src: 'maskable-icon-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable'
        }
      ],
      shortcuts: [
        {
          name: '新增支出',
          short_name: '記帳',
          description: '立即新增一筆消費紀錄',
          url: mount + 'total/entry',
          icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
        },
        {
          name: '全消費總覽',
          short_name: '總覽',
          description: '查看所有消費統計與列表',
          url: mount + 'total',
          icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
        }
      ]
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,png,svg,ico}'],
      navigateFallback: mount
    },
    client: {
      installPrompt: true
    },
    devOptions: {
      enabled: true,
      suppressWarnings: true,
      navigateFallbackAllowlist: [/^\/$/],
      type: 'module'
    }
  },
  vite: {
    optimizeDeps: {
      include: [
        '@vue/devtools-core',
        '@vue/devtools-kit',
        'workbox-window',
        '@supabase/supabase-js'
      ]
    }
  }
})
