import type { NitroConfig } from 'nitropack'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { estimateArticleReadingMinutes } from './app/utils/articleReadingTime'
import { teamOrderKey } from './app/utils/compareTeamStems'
import { archiveEnabled, archivePrerenderRoutes, archiveRoutes, stagingCiBranch } from './scripts/historical-archive'
import { assertReviewWorker, isolatedReview, reviewWorkerName } from './scripts/review-build'
import { assertStagingWorker, readStagingConfig } from './scripts/staging-build'
import { readTeamLeagueSources } from './scripts/team-league-sources'

const staging = readStagingConfig(process.env)
if (process.env.WORKERS_CI === '1' && process.env.WORKERS_CI_BRANCH === stagingCiBranch && !staging && !process.argv.includes('prepare')) {
  throw new Error('Use the guarded staging build command for this branch.')
}
// Only the guarded staging build registers these unlisted routes. Reuse
// the actual page files so there is no second copy of the site to maintain.
const comparisons = staging
  ? [
      { name: 'vergleich-startseite', path: '/vergleich/startseite', file: fileURLToPath(new URL('./app/pages/index.vue', import.meta.url)) },
      { name: 'vergleich-mannschaften', path: '/vergleich/mannschaften', file: fileURLToPath(new URL('./app/pages/mannschaften/index.vue', import.meta.url)) },
    ]
  : []

const productionBuild = process.env.WORKERS_CI === '1' && process.env.WORKERS_CI_BRANCH === 'main'

function requireBindingId(variable: string, format: RegExp) {
  const id = process.env[variable]?.trim()
  if (!id || !format.test(id)) {
    throw new Error(`Set ${variable} to the ID of the existing production binding before building main.`)
  }
  return id
}

// Keep flat .html prerender output for the existing Cloudflare routes.
const prerender = {
  crawlLinks: true,
  autoSubfolderIndex: false,
  failOnError: true,
  routes: [...comparisons.map(page => page.path), '/', '/kontakt', '/impressum', '/datenschutz', '/sitemap.xml', '/api/navigation.json', '/api/search.json', ...(archiveEnabled ? archivePrerenderRoutes() : [])],
} satisfies NonNullable<NitroConfig['prerender']>

const runtimeReplacements: Record<string, string> = isolatedReview
  ? {
      // OG 6 still loads its metadata helper in a zero-runtime Worker.
      // Keep its build-time images and omit both runtime signing lookups.
      'cloudflareEnv?.NUXT_OG_IMAGE_SECRET': 'undefined',
      'c.ogImage?.secret': 'undefined',
    }
  : staging
    ? {}
    : {
        'process.env.STUDIO_GITHUB_CLIENT_ID': JSON.stringify(process.env.STUDIO_GITHUB_CLIENT_ID),
        'process.env.STUDIO_GITHUB_CLIENT_SECRET': JSON.stringify(process.env.STUDIO_GITHUB_CLIENT_SECRET),
      }

const nitro = {
  minify: true,
  storage: {
    cache: isolatedReview
      ? { driver: 'memory' }
      : { driver: 'cloudflare-kv-binding', binding: 'NULIGA_CACHE' },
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
    wrangler: staging?.wrangler ?? (isolatedReview
      ? { name: reviewWorkerName }
      : {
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
        }),
  },
  virtual: {
    '#team-league-sources': async () => {
      const sources = await readTeamLeagueSources(fileURLToPath(new URL('./content/mannschaften', import.meta.url)))
      return `export const comparisonEnabled = ${Boolean(staging)}; export const useBuildTeamRoster = ${isolatedReview}; export default ${JSON.stringify(sources)}`
    },
    'sharp': 'export default function sharp() { return {} }',
  },
  replace: runtimeReplacements,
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
  ...(staging ? { site: { url: staging.origin, indexable: false } } : {}),
  appConfig: { isolatedReview, staging: Boolean(staging), archiveEnabled },
  routeRules: {
    ...(staging ? { '/**': { headers: { 'X-Robots-Tag': 'noindex, nofollow' } } } : {}),
    ...(archiveEnabled && {
      [archiveRoutes.index]: { prerender: true, robots: false },
      [`${archiveRoutes.sources}/**`]: { prerender: true, robots: false },
      [`${archiveRoutes.reports}/**`]: { prerender: true, robots: false },
    }),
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
    'nitro:build:before': (nitro) => {
      if (staging) {
        if (nitro.options.preset !== 'cloudflare-module') {
          throw new Error('Staging requires the Cloudflare Worker preset')
        }
        nitro.hooks.hook('compiled', () => assertStagingWorker(staging, nitro.options.output.serverDir))
      }
      if (isolatedReview) {
        if (nitro.options.preset !== 'cloudflare-module') {
          throw new Error('The isolated review requires the Cloudflare Worker preset')
        }
        nitro.hooks.hook('compiled', () => assertReviewWorker(nitro.options.output.serverDir))
        // Content uses its local SQLite adapter during prerender. The uploaded
        // Worker can serve public snapshots, but must never open a runtime DB.
        nitro.options.alias['#content/adapter'] = fileURLToPath(new URL('./scripts/isolated-review-content.ts', import.meta.url))
      }
    },
    'content:file:afterParse': ({ collection, content, file }) => {
      if (collection.name === 'team' && typeof content.stem === 'string') {
        content.teamOrder = teamOrderKey(content.stem)
      }
      if (collection.name === 'archiveSource') {
        const source = typeof file.body === 'string'
          ? file.body.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '').replace(/<!--[\s\S]*?-->/g, '').trim()
          : ''
        if (content.archiveArticle === true ? !source || content.archiveOriginal !== true : !!source) {
          throw new Error(`Invalid archive source ${file.path}: publish only verified original text, or a source notice without prose.`)
        }
      }
      const isPublishedArticle = collection.name === 'article' && content.published === true
      const isArchiveArticle = collection.name === 'archiveReport'
        || (collection.name === 'archiveSource' && content.archiveArticle === true)
      if (collection.name === 'article' || collection.name === 'archiveReport' || collection.name === 'archiveSource') {
        delete content.readingMinutes
        if (isPublishedArticle || isArchiveArticle) {
          content.readingMinutes = estimateArticleReadingMinutes(content.body as Parameters<typeof estimateArticleReadingMinutes>[0])
        }
      }
      if (collection.name === 'article') {
        delete content.markdownSource
        if (isPublishedArticle && typeof file.body === 'string') {
          content.markdownSource = file.body.replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '').trim()
        }
      }
    },
    'pages:extend': (pages) => {
      pages.push(...comparisons)
      if (!archiveEnabled) {
        for (let index = pages.length - 1; index >= 0; index--) {
          if (pages[index]?.path.startsWith(archiveRoutes.index)) {
            pages.splice(index, 1)
          }
        }
      }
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
        name: 'Geist',
        provider: 'local',
        weights: ['100 900'],
        preload: true,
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
    ...(isolatedReview ? { zeroRuntime: true } : {}),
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
      ...(isolatedReview ? { secret: false } : {}),
      ...(staging ? { secret: staging.signingKey, strict: true } : {}),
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
    exclude: [...comparisons.map(page => page.path), archiveRoutes.index, `${archiveRoutes.index}/**`],
  },

  studio: isolatedReview || staging
    ? false
    : {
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
