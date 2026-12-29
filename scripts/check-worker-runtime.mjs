import assert from 'node:assert/strict'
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

async function publicPage(path) {
  const response = await request(path)
  assert.equal(response.status, 200, path)
  const $ = load(await response.text())
  const directives = value => (value ?? '').replace(/:\s+/g, ':')
  const blocked = /(?:^|[\s,]|googlebot:)(?:noindex|nofollow|none)(?=$|[\s,])/i
  assert.doesNotMatch(directives(response.headers.get('x-robots-tag')), blocked, `${path}: X-Robots-Tag`)
  for (const meta of $('meta[name="robots" i], meta[name="googlebot" i]')) {
    assert.doesNotMatch(directives($(meta).attr('content')), blocked, `${path}: robots meta`)
  }
  const expected = canonical + path
  const normalizeRoot = url => url === canonical ? `${canonical}/` : url
  const links = $('head link[rel~="canonical" i]')
  const urls = $('head meta[property="og:url" i]')
  assert.equal(links.length, 1, `${path}: canonical count`)
  assert.equal(normalizeRoot(links.attr('href')), expected, `${path}: canonical`)
  assert.equal(urls.length, 1, `${path}: og:url count`)
  assert.equal(normalizeRoot(urls.attr('content')), expected, `${path}: og:url`)
  return $
}

await check('homepage exposes public search metadata', async () => {
  await publicPage('/')
})

await check('contact renders a public mail action', async () => {
  const $ = await publicPage('/kontakt')
  assert.match($('h1').text(), /Kontakt/)
  assert.match($('main').text(), /@schachfreunde-biberach\.de/)
})

await check('article body and canonical reach users without JavaScript', async () => {
  const $ = await publicPage(article)
  assert.match($('h1').text(), /Biberacher Schach-Sommer 2025/)
  assert.match($('main').text(), /Erfreuliche Teilnehmerzahl/)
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

await check('individual WhatsApp previews and standard wide cards', async () => {
  const urls = new Set()
  for (const path of ['/mannschaften', '/mannschaften/mannschaft-1', '/mannschaften/mannschaft-jugend-1', '/spielplan', '/blog']) {
    await publicPage(path)
    for (const agent of ['WhatsApp/2.24.20.72 A', 'Discordbot/2.0', 'WhatsApp/2.24.20.72 i']) {
      const square = agent.startsWith('WhatsApp/')
      const response = await request(`${path}?preview=check`, { 'User-Agent': agent })
      assert.equal(response.status, 200)
      assert.match(response.headers.get('vary') ?? '', /user-agent/i)
      const $ = load(await response.text())
      const image = $('meta[property="og:image"]')
      assert.equal(image.length, 1)
      assert($('meta[property="og:description"]').attr('content'))
      const alt = $('meta[property="og:image:alt"]').attr('content')
      assert(alt?.includes('Schachfreunde Heilbronn-Biberach'))
      if (path.startsWith('/mannschaften/')) {
        assert(alt.startsWith($('meta[property="og:title"]').attr('content')))
      }
      const url = new URL(image.attr('content'))
      assert.equal(url.origin, canonical)
      // The Worker can return a static, prerendered page or a signed SSR card.
      if (url.pathname.startsWith('/_og/d/')) {
        assert.match(url.pathname, /(?:,|%2C)s_[^./]+\.png$/i)
      }
      else {
        assert.match(url.pathname, /^\/_og\/s\/o_[a-f0-9]+\.png$/)
      }
      const png = await request(url.pathname + url.search)
      assert.equal(png.status, 200)
      assert.match(png.headers.get('content-type') ?? '', /^image\/png/)
      const bytes = await png.arrayBuffer()
      const pixels = new DataView(bytes)
      if (!square) {
        const twitter = $('meta[name="twitter:image"]')
        assert.equal(twitter.length, 1)
        // OG v7 can serialize the same props in different orders for the
        // composable return value and final head. Check the actual images.
        const link = new URL(twitter.attr('content'))
        assert.equal(link.origin, canonical)
        if (link.href !== url.href) {
          const alternate = await request(link.pathname + link.search)
          assert.equal(alternate.status, 200)
          assert.deepEqual(await alternate.arrayBuffer(), bytes)
        }
      }
      if (square) {
        assert.match(response.headers.get('cache-control') ?? '', /no-store/)
      }
      const dimensions = ['width', 'height'].map(key => Number($(`meta[property="og:image:${key}"]`).attr('content')))
      assert.deepEqual(dimensions, square ? [1080, 1080] : [1200, 630])
      assert.deepEqual([pixels.getUint32(16), pixels.getUint32(20)], dimensions)
      urls.add(url.href)
    }
  }
  assert.equal(urls.size, 10)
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
