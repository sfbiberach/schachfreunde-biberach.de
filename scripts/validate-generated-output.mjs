import { access, readdir, readFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { load } from 'cheerio'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const contentDir = resolve(rootDir, 'content')
const publicDir = resolve(rootDir, '.output/public')

async function assertPayloadReferences(directory = publicDir) {
  const entries = await readdir(directory, { withFileTypes: true })

  for (const entry of entries) {
    const filePath = resolve(directory, entry.name)

    if (entry.isDirectory()) {
      await assertPayloadReferences(filePath)
      continue
    }

    if (!entry.name.endsWith('.html')) {
      continue
    }

    const html = await readFile(filePath, 'utf8')
    // OG v7 only prerenders the final image per key. Both the ordinary and
    // the Worker-selected WhatsApp variant must resolve in the static output.
    const wide = html.match(/property="og:image" content="([^"]+)"/)?.[1]
    const twitter = [...html.matchAll(/name="twitter:image" content="([^"]+)"/g)]
    if (wide && (twitter.length !== 1 || twitter[0][1] !== wide)) {
      throw new Error(`Expected a single wide Twitter preview for ${filePath}`)
    }
    for (const [, url] of html.matchAll(/<meta (?:name="sfb:whatsapp"|property="og:image"|name="twitter:image") content="([^"]+)"/g)) {
      const { pathname } = new URL(url, 'https://www.schachfreunde-biberach.de')
      if (pathname.startsWith('/_og/s/')) {
        await access(resolve(publicDir, pathname.slice(1)))
      }
    }
    const payloadSources = html.matchAll(/data-src="([^"?]*\/_payload\.json)(?:\?[^"?]*)?"/g)

    for (const [, source] of payloadSources) {
      const payloadPath = resolve(publicDir, source.replace(/^\/+/, ''))

      try {
        await access(payloadPath)
      }
      catch (error) {
        if (error.code === 'ENOENT') {
          throw new Error(`Generated HTML ${relative(publicDir, filePath)} references missing payload: ${source}`)
        }

        throw error
      }
    }
  }
}

async function readRoute(route) {
  const candidates = route
    ? [resolve(publicDir, `${route}.html`), resolve(publicDir, route, 'index.html')]
    : [resolve(publicDir, 'index.html')]

  for (const candidate of candidates) {
    try {
      return await readFile(candidate, 'utf8')
    }
    catch (error) {
      if (error.code !== 'ENOENT') {
        throw error
      }
    }
  }

  throw new Error(`Generated route is missing: /${route}`)
}

async function assertRoute(route, expected) {
  const html = await readRoute(route)

  for (const needle of expected) {
    if (!html.includes(needle)) {
      throw new Error(`Generated route /${route} is missing ${needle}`)
    }
  }
}

const searchableCollections = [
  { directory: 'blog/article', routePrefix: '/blog/article' },
  { directory: 'mannschaften', routePrefix: '/mannschaften' },
  { directory: 'turniere', routePrefix: '/turniere' },
]

function stripOrderingPrefix(segment) {
  return segment.replace(/^\d+\./, '')
}

async function findUnpublishedRoutes({ directory, routePrefix }) {
  const collectionDir = resolve(contentDir, directory)
  const routes = []

  async function visit(currentDir) {
    const entries = await readdir(currentDir, { withFileTypes: true })

    for (const entry of entries) {
      const filePath = resolve(currentDir, entry.name)

      if (entry.isDirectory()) {
        await visit(filePath)
        continue
      }

      if (!/\.(?:md|ya?ml)$/.test(entry.name)) {
        continue
      }

      const source = await readFile(filePath, 'utf8')
      const publishedLine = source.split(/\r?\n/).find(line => line.startsWith('published:'))
      const published = publishedLine
        ?.slice('published:'.length)
        .trim()
        .replace(/^['"]/, '')
        .replace(/['"]$/, '')

      if (published === 'true') {
        continue
      }

      const route = relative(collectionDir, filePath)
        .replace(/\\/g, '/')
        .replace(/\.(?:md|ya?ml)$/, '')
        .split('/')
        .map(stripOrderingPrefix)
        .join('/')

      routes.push(`${routePrefix}/${route}`)
    }
  }

  await visit(collectionDir)
  return routes
}

async function assertPublicIndexes() {
  const sections = JSON.parse(await readFile(resolve(publicDir, 'api/search.json'), 'utf8'))
  const ids = sections.map(section => section.id).filter(id => typeof id === 'string')

  if (!ids.some(id => id === '/impressum' || id.startsWith('/impressum#'))) {
    throw new Error('Generated search index does not contain the page collection.')
  }

  const unpublishedRoutes = (await Promise.all(searchableCollections.map(findUnpublishedRoutes))).flat()
  const sitemap = load(await readFile(resolve(publicDir, 'sitemap.xml'), 'utf8'), { xml: true })
  const paths = new Set(sitemap('url > loc').toArray().map(loc => decodeURI(new URL(sitemap(loc).text()).pathname)))
  if (unpublishedRoutes.some(route => paths.has(route))) {
    throw new Error('Generated sitemap exposes unpublished content.')
  }

  const exposedRoute = unpublishedRoutes.find(route => ids.some(id => id === route || id.startsWith(`${route}#`)))

  if (exposedRoute) {
    throw new Error(`Generated search index exposes unpublished content: ${exposedRoute}`)
  }
}

await assertRoute('', ['<header', '<main', '<footer', 'SF HN-Biberach'])
const isolatedReview = process.env.WORKERS_CI_BRANCH === 'codex/schach-ui-integration'
await assertRoute('spielplan', ['<h1', 'Spielplan', 'og:image', isolatedReview ? 'noindex' : 'sfb:whatsapp'])
await assertRoute('mannschaften', ['href="/spielplan"'])
await assertRoute('impressum', ['Impressum'])
await assertRoute('datenschutz', ['Datenschutz'])

const endpoints = [
  'api/navigation.json',
  'api/search.json',
  'blog/rss.xml',
  'sitemap.xml',
  'manifest.webmanifest',
]

for (const endpoint of endpoints) {
  try {
    await readFile(resolve(publicDir, endpoint))
  }
  catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Generated endpoint is missing: /${endpoint}`)
    }

    throw error
  }
}

await assertPublicIndexes()
await assertPayloadReferences()

console.log('Validated the generated site shell, legal routes, published search index and sitemap, public endpoints, and payload references.')
