import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import process from 'node:process'
import { load } from 'cheerio'

// Only the localhost preview is allowed: never hit live Studio or production services.
const base = new URL(process.argv[2] ?? 'http://127.0.0.1:39143')
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'use a local Worker preview')

const article = '/blog/article/biberacher-schachsommer-2025'
const canonical = 'https://www.schachfreunde-biberach.de'
let failures = 0

async function request(path, headers) {
  return fetch(new URL(path, base), { headers, redirect: 'manual', signal: AbortSignal.timeout(15000) })
}

async function check(name, run) {
  try {
    await run()
    console.log('PASS', name)
  }
  catch (error) {
    failures++
    console.error('FAIL', name, error.message)
  }
}

await check('contact renders a public mail action', async () => {
  const response = await request('/kontakt')
  assert.equal(response.status, 200)
  const $ = load(await response.text())
  assert.match($('h1').text(), /Kontakt/)
  assert.match($('main').text(), /@schachfreunde-biberach\.de/)
})

await check('article body and canonical reach users without JavaScript', async () => {
  const response = await request(article)
  assert.equal(response.status, 200)
  const $ = load(await response.text())
  assert.match($('h1').text(), /Biberacher Schach-Sommer 2025/)
  assert.match($('main').text(), /Erfreuliche Teilnehmerzahl/)
  assert.equal($('link[rel="canonical"]').attr('href'), canonical + article)
})

await check('RSS is XML and contains production article links', async () => {
  const response = await request('/blog/rss.xml')
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') ?? '', /xml/)
  const body = await response.text()
  assert.match(body, /<rss\b/)
  assert(body.includes(canonical + article))
})

await check('sitemap uses canonical origin and contains the article', async () => {
  const response = await request('/sitemap.xml')
  assert.equal(response.status, 200)
  const body = await response.text()
  assert.match(body, /<(?:urlset|sitemapindex)\b/)
  if (body.includes('<urlset')) {
    assert(body.includes(canonical + article))
  }
})

await check('navigation and search indexes return JSON', async () => {
  for (const route of ['/api/navigation.json', '/api/search.json']) {
    const response = await request(route)
    assert.equal(response.status, 200, route)
    assert.match(response.headers.get('content-type') ?? '', /json/, route)
    assert((await response.text()).length > 2, route)
  }
})

await check('team directory serves the new WhatsApp preview and preserves the wide card', async () => {
  for (const [agent, square] of [['WhatsApp/2.24.20.72 A', true], ['Discordbot/2.0', false], ['WhatsApp/2.24.20.72 i', true]]) {
    const headers = { 'User-Agent': agent }
    const response = await request('/mannschaften?preview=check', headers)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('vary') ?? '', /user-agent/i)
    const $ = load(await response.text())
    const image = $('meta[property="og:image"]')
    assert.equal(image.length, 1)
    assert.match($('meta[property="og:title"]').attr('content') ?? '', /Mannschaften/)
    assert($('meta[property="og:description"]').attr('content'))
    const url = new URL(image.attr('content'))
    assert.equal(url.origin, canonical)
    if (square) {
      assert.match(response.headers.get('cache-control') ?? '', /no-store/)
      assert.equal(url.pathname, '/_og/mannschaften-696523d3.png')
    }
    else {
      assert(url.pathname.startsWith('/_og/d/'))
    }
    const dimensions = ['width', 'height'].map(key => Number($(`meta[property="og:image:${key}"]`).attr('content')))
    assert.deepEqual(dimensions, square ? [1080, 1080] : [1200, 630])
    // Fetch only from the local preview. The wide card requires a runtime signing key.
    if (square) {
      const png = await request(url.pathname, headers)
      assert.equal(png.status, 200)
      assert.match(png.headers.get('content-type') ?? '', /^image\/png/)
      const bytes = await png.arrayBuffer()
      const data = new DataView(bytes)
      assert.equal(data.getUint32(0), 0x89504E47)
      assert.deepEqual([data.getUint32(16), data.getUint32(20)], dimensions)
      assert.equal(createHash('sha256').update(new Uint8Array(bytes)).digest('hex').slice(0, 8), '696523d3')
    }
  }
})

await check('trailing slash redirects to the canonical route', async () => {
  const response = await request('/kontakt/')
  assert([301, 302, 307, 308].includes(response.status), `redirect status: ${response.status}`)
  assert.equal(new URL(response.headers.get('location') ?? '', base).pathname, '/kontakt')
})

await check('unknown team uses the Worker database without a server error', async () => {
  const response = await request('/api/teams/nitro-smoke-nonexistent-4628')
  assert.equal(response.status, 404)
})

await check('missing article gives a real 404', async () => {
  const response = await request('/blog/article/nitro-smoke-nonexistent-4628')
  assert.equal(response.status, 404)
})

await check('Studio landing and authentication boundary have no Worker 500', async () => {
  const landing = await request('/_studio')
  assert([200, 302, 307, 404].includes(landing.status), `/_studio status: ${landing.status}`)
  const session = await request('/__nuxt_studio/auth/session')
  assert([200, 401, 403].includes(session.status), `session status: ${session.status}`)
  if (session.status === 200) {
    assert.match(session.headers.get('content-type') ?? '', /json/)
  }
})

process.exitCode = Number(failures > 0)
