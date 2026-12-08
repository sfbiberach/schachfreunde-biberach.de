import type { NitroConfig } from 'nitropack'
import process from 'node:process'

const workersBuild = process.env.WORKERS_CI === '1'
const workersBranch = process.env.WORKERS_CI_BRANCH
if (workersBuild && !workersBranch) {
  throw new Error('Cloudflare Workers Builds must set WORKERS_CI_BRANCH.')
}
const productionBuild = workersBuild && workersBranch === 'main'

function requireBindingId(variable: string, format: RegExp) {
  const id = process.env[variable]?.trim()
  if (!id || !format.test(id)) {
    throw new Error(`Set ${variable} to the ID of the existing production binding before building main.`)
  }
  return id
}

// The Cloudflare build still uses Nitro 2's flat .html output.
const prerender = {
  crawlLinks: true,
  autoSubfolderIndex: false,
  failOnError: true,
  ignore: [route => route.startsWith('/mannschaften/') && !route.endsWith('/_payload.json')],
  routes: ['/', '/kontakt', '/impressum', '/datenschutz', '/sitemap.xml', '/api/navigation.json', '/api/search.json'],
} satisfies NonNullable<NitroConfig['prerender']>

const nitro = {
  storage: {
    cache: {
      driver: 'cloudflare-kv-binding',
      binding: 'NULIGA_CACHE',
    },
  },
  devStorage: {
    cache: {
      driver: 'fs',
      base: './.data/nuliga-cache',
    },
  },
  prerender,
  cloudflare: {
    deployConfig: true,
    nodeCompat: true,
    wrangler: {
      ...(productionBuild && { name: 'schachfreunde-biberach-de' }),
      d1_databases: [{
        binding: 'DB',
        ...(productionBuild && {
          database_id: requireBindingId('SFB_PRODUCTION_D1_DATABASE_ID', /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i),
        }),
      }],
      kv_namespaces: [{
        binding: 'NULIGA_CACHE',
        ...(productionBuild && {
          id: requireBindingId('SFB_PRODUCTION_KV_NAMESPACE_ID', /^[\da-f]{32}$/i),
        }),
      }],
    },
  },
  virtual: {
    sharp: 'export default function sharp() { return {} }',
  },
  replace: {
    'process.env.STUDIO_GITHUB_CLIENT_ID': JSON.stringify(process.env.STUDIO_GITHUB_CLIENT_ID),
    'process.env.STUDIO_GITHUB_CLIENT_SECRET': JSON.stringify(process.env.STUDIO_GITHUB_CLIENT_SECRET),
  },
} satisfies NitroConfig

export default defineNuxtConfig({

  extends: [
    '@happydesigns/ui/content',
  ],

  modules: [
    '@nuxt/eslint',
    '@nuxtjs/seo',
    '@nuxt/image',
    '@vite-pwa/nuxt',
    '@nuxt/scripts',
  ],

  devtools: { enabled: true },

  css: ['~/assets/css/main.css'],
  ui: {
    theme: {
      colors: [
        'primary',
        'secondary',
        'info',
        'success',
        'warning',
        'error',
        'jugend',
        'mannschaft',
        'verein',
      ],
    },
  },
  routeRules: {
    '/': { prerender: true },
    '/blog/rss.xml': { prerender: true },
    '/kontakt': { prerender: true },
    '/mannschaften': { prerender: true },
  },

  experimental: {
    viewTransition: true,
  },

  compatibilityDate: '2026-07-09',

  nitro,

  hooks: {
    'pages:extend': (pages) => {
      if (process.env.NUXT_MEDIA_PREVIEW !== '1') {
        for (let index = pages.length - 1; index >= 0; index -= 1) {
          if (pages[index]?.path.startsWith('/__media')) {
            pages.splice(index, 1)
          }
        }
      }
    },
    'build:manifest': (manifest) => {
      for (const chunk of Object.values(manifest)) {
        if (chunk.resourceType === 'script') {
          chunk.preload = false
        }
      }
    },
  },

  eslint: {
    config: {
      stylistic: true,
      standalone: false,
    },
  },

  fonts: {
    families: [
      {
        name: 'Inter',
        provider: 'google',
        weights: [400, 500, 600, 700],
        styles: ['normal'],
        subsets: ['latin'],
        global: true,
      },
      {
        name: 'Lora',
        provider: 'google',
        weights: [400, 500, 600, 700],
        styles: ['normal'],
        subsets: ['latin'],
        global: true,
      },
    ],
  },

  icon: {
    fallbackToApi: false,
    serverBundle: {
      collections: ['heroicons', 'lucide', 'ph', 'simple-icons'],
      remote: 'jsdelivr',
    },
    clientBundle: {
      scan: {
        globInclude: ['**/*.{vue,js,mjs,ts,jsx,tsx,md,mdc,mdx,yml,yaml}'],
      },
      sizeLimitKb: 256,
    },
  },

  image: {
    quality: 80,
    format: ['avif', 'webp', 'jpg'],
  },

  ogImage: {
    enabled: true,
    defaults: {
      width: 1200,
      height: 630,
      extension: 'png',
      emojis: false,
      cacheMaxAgeSeconds: 60 * 60 * 24 * 7,
    },
    buildCache: true,
    runtimeCacheStorage: 'cache',
    security: {
      maxDimension: 1350,
      maxDpr: 1,
      renderTimeout: 10_000,
      imageFetchTimeout: 3_000,
      maxQueryParamSize: 2048,
      restrictRuntimeImagesToOrigin: true,
    },
  },
  pwa: {
    manifest: {
      name: 'Schachfreunde Heilbronn-Biberach 1978 e. V.',
      short_name: 'SF HN-Biberach',
      description: 'Der Schachverein im Heilbronner Stadtteil Biberach',
      theme_color: '#171717',
      background_color: '#171717',
      icons: [
        {
          src: 'pwa-64x64.png',
          sizes: '64x64',
          type: 'image/png',
        },
        {
          src: 'pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: 'pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: 'maskable-icon-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    registerType: 'autoUpdate',
    devOptions: {
      enabled: false,
    },
    client: {
      registerPlugin: false,
    },
    workbox: {
      globIgnores: ['**/_worker.js/**/*'],
    },
  },

  sitemap: {
    zeroRuntime: true,
  },

  studio: {
    repository: {
      provider: 'github',
      owner: 'sfbiberach',
      repo: 'schachfreunde-biberach.de',
      branch: 'main',
    },
  },
  variants: {
    registry: {
      team: {
        extends: 'event',
      },
      tournament: {
        extends: 'event',
      },
    },
  },

})
