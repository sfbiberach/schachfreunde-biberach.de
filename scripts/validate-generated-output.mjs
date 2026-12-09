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

async function assertSearchIndex() {
  const sections = JSON.parse(await readFile(resolve(publicDir, 'api/search.json'), 'utf8'))
  const ids = sections.map(section => section.id).filter(id => typeof id === 'string')

  if (!ids.some(id => id === '/impressum' || id.startsWith('/impressum#'))) {
    throw new Error('Generated search index does not contain the page collection.')
  }

  const unpublishedRoutes = (await Promise.all(searchableCollections.map(findUnpublishedRoutes))).flat()
  const exposedRoute = unpublishedRoutes.find(route => ids.some(id => id === route || id.startsWith(`${route}#`)))

  if (exposedRoute) {
    throw new Error(`Generated search index exposes unpublished content: ${exposedRoute}`)
  }
}

await assertRoute('', ['<header', '<main', '<footer', 'SF HN-Biberach'])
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

if (process.env.SFB_BUILD_TARGET === 'staging') {
  const index = 'blog/archiv'
  const source = `${index}/quellen/stegstreckerpokal-2025-entschieden`
  const report = `${index}/berichte/ergebnisse-7-biber-jugend-cup`
  const notice = `${index}/quellen/ausgabe-2011-04-11`
  const indexHtml = load(await readRoute(index))
  const total = indexHtml('p[aria-live="polite"]').text().match(/Gefundene Einträge:\s*(\d+)/)?.[1]
  if (!total || Number(total) < 2 || !indexHtml('a[href^="/blog/archiv/berichte/"]').length) {
    throw new Error('Generated archive index has no usable article cards')
  }
  await assertRoute(source, ['Stegstreckerpokal', 'Nachrichten.pdf#page=9'])
  await assertRoute(report, ['Altersklasse U8'])
  await assertRoute(notice, ['Quellenhinweis', '2011.pdf#page=26'])
  for (const route of [index, source, report, notice]) {
    const $ = load(await readRoute(route))
    if (!$('meta[name="robots"]').attr('content')?.includes('noindex')) {
      throw new Error(`Generated archive route /${route} must be noindex`)
    }
    await access(resolve(publicDir, route, '_payload.json'))
  }
  const payload = await readFile(resolve(publicDir, index, '_payload.json'), 'utf8')
  const payloadRoutes = JSON.parse(payload).filter(value =>
    typeof value === 'string' && /^\/blog\/archiv\/(?:quellen|berichte)\/[a-z0-9-]+$/.test(value),
  )
  for (const route of [source, report, notice]) {
    if (!payloadRoutes.includes(`/${route}`)) {
      throw new Error(`Generated archive index payload omits /${route}`)
    }
  }
  for (const route of payloadRoutes) {
    await readRoute(route.slice(1))
    await access(resolve(publicDir, route.slice(1), '_payload.json'))
  }
  console.log(`Validated ${total} default archive entries and ${payloadRoutes.length} detail pages, matching payload routes and three representative noindex pages.`)
}

await assertSearchIndex()
await assertPayloadReferences()

console.log('Validated the generated site shell, legal routes, published search index, public endpoints, and payload references.')
