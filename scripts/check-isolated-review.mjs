import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { load } from 'cheerio'

const require = createRequire(import.meta.url)
const requireWrangler = createRequire(require.resolve('wrangler/package.json'))
const { Miniflare, convertV4MiniflareOptions } = requireWrangler('miniflare')
const server = resolve('.output/server')
const readJson = async path => JSON.parse(await readFile(path, 'utf8'))
const config = await readJson(resolve(server, 'wrangler.json'))
assert(!config.d1_databases && !config.kv_namespaces && !config.vars)
const modules = [config.main, ...(await readdir(server, { recursive: true }))
  .filter(file => file !== config.main && /\.(?:mjs|js|wasm)$/.test(file))]
  .map(path => ({ path: resolve(server, path), type: path.endsWith('.wasm') ? 'CompiledWasm' : 'ESModule' }))
const review = 'https://codex-schach-ui-integration-schachfreunde-biberach-de.sf-hnbiberach.workers.dev'
const production = 'https://www.schachfreunde-biberach.de'
const calendar = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//SFB//Isolated review test//DE',
  'BEGIN:VEVENT',
  'UID:isolated-review-fixture',
  `DTSTART;VALUE=DATE:${new Date(Date.now() + 86400000).toISOString().slice(0, 10).replaceAll('-', '')}`,
  'SUMMARY:Lokaler Testtermin',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')
const group = await readFile('tests/fixtures/nuliga-group.html', 'utf8')
const team = await readFile('tests/fixtures/nuliga-team.html', 'utf8')
const groupWithClubTeams = group.replace(
  /^.+SF HN-Biberach 1.+$/m,
  row => [1, 2, 3, 4].map(number => row.replace('teamtable=101', `teamtable=${100 + number}`).replace('SF HN-Biberach 1', `SF HN-Biberach ${number}`)).join('\n'),
)
const archive = await readJson('docs/legacy-team-og-assets.json')

for (const injected of [false, true]) {
  let calendarReads = 0
  let directoryReads = 0
  let leagueReads = 0
  let leagueUnavailable = true
  const worker = new Miniflare(convertV4MiniflareOptions({
    name: config.name,
    cf: false,
    port: 0,
    modules,
    modulesRoot: server,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    assets: {
      binding: 'ASSETS',
      directory: resolve(server, config.assets.directory),
      routerConfig: { has_user_worker: true },
    },
    ...(injected
      ? {
          d1Databases: { DB: 'injected-review-test-db' },
          kvNamespaces: { NULIGA_CACHE: 'injected-review-test-kv' },
          bindings: {
            STUDIO_GITHUB_CLIENT_ID: 'never-use-test-id',
            STUDIO_GITHUB_CLIENT_SECRET: 'never-use-test-secret',
            NUXT_STUDIO_AUTH_SESSION_SECRET: 'never-use-test-session-secret-and-not-real',
            NUXT_OG_IMAGE_SECRET: 'never-use-test-og-secret',
          },
        }
      : {}),
    outboundService(request) {
      const url = new URL(request.url)
      if (url.hostname === 'calendar.google.com') {
        calendarReads++
        return new Response(calendar, { headers: { 'Content-Type': 'text/calendar' } })
      }
      if (url.hostname === 'svw-schach.liga.nu') {
        if (url.pathname.endsWith('/clubTeams')) {
          directoryReads++
          if (leagueUnavailable) {
            return new Response(null, { status: 503 })
          }
          const groupLink = '/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa/groupPage?championship=W%C3%9C+25%2F26&amp;group=4211'
          return new Response(`<table><tr><td>Mannschaft 1</td><td><a href="${groupLink}">OL</a></td></tr></table>`)
        }
        leagueReads++
        if (leagueUnavailable) {
          return new Response(null, { status: 503 })
        }
        const groupId = url.searchParams.get('group')
        const fixture = url.pathname.endsWith('/groupPage')
          ? groupWithClubTeams
          : team.replaceAll('SF HN-Biberach 1', `SF HN-Biberach ${Number(url.searchParams.get('teamtable')) - 100}`)
        const body = fixture.replaceAll('group=4211', `group=${groupId}`)
        return new Response(body, { headers: { 'Content-Type': 'text/html' } })
      }
      throw new Error(`Unexpected outbound request: ${url.origin}`)
    },
  }))
  const request = (pathname, init = {}, host = review) => worker.dispatchFetch(`${host}${pathname}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
    ...init,
  })
  try {
    const db = injected ? await worker.getD1Database('DB') : undefined
    const kv = injected ? await worker.getKVNamespace('NULIGA_CACHE') : undefined
    await db?.exec('CREATE TABLE review_canary (value TEXT);')
    await db?.exec('INSERT INTO review_canary VALUES (\'must stay local\');')
    await kv?.put('review-canary', 'must stay local')

    const pages = [
      '/',
      '/kontakt',
      '/blog',
      '/blog/article/biberacher-schachsommer-2025',
      '/mannschaften',
      '/mannschaften/mannschaft-1',
      '/mannschaften/mannschaft-jugend-1',
      '/spielplan',
    ]
    for (const path of [...pages, '/blog/rss.xml', '/api/search.json']) {
      const response = await request(path)
      assert.equal(response.status, 200, path)
      if (pages.includes(path)) {
        const html = await response.text()
        assert.doesNotMatch(html, /Technische Vorschau|Inhalte aus dem Build|Studio deaktiviert/)
        const robots = load(html)('meta[name="robots"]').attr('content')
        assert.match(robots ?? '', /\bnoindex\b/i, path)
      }
      else {
        await response.arrayBuffer()
      }
    }

    const dump = await request('/__nuxt_content/article/sql_dump.txt')
    assert.equal(dump.status, 200)
    const articleSql = gunzipSync(Buffer.from(await dump.text(), 'base64')).toString('utf8')
    assert.match(articleSql, /degenhard-hermann-duell-viertes-biberacher-schach-sommer-turnier/)
    assert.doesNotMatch(articleSql, /sf-hn-biberach-1-stuttgarter-sf-1|9-biber-jugend-cup-dank-und-ausblick/)
    assert.equal((await request('/blog/article/degenhard-hermann-duell-viertes-biberacher-schach-sommer-turnier')).status, 200)
    const query = await request('/__nuxt_content/article/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT * FROM _content_article ORDER BY "path" ASC LIMIT 1' }),
    })
    assert.equal(query.status, 503)

    const outage = await request('/api/club-pulse')
    assert.equal(outage.status, 503)
    assert.equal(outage.headers.get('cache-control'), 'no-store')
    const unavailable = await outage.json()
    assert.equal(unavailable.configuredTeams, 6)
    assert.equal(unavailable.availableTeams, 0)
    assert.equal(directoryReads, 1)
    assert.equal(leagueReads, 6)

    leagueUnavailable = false
    leagueReads = 0
    const league = await request('/api/teams/mannschaft-1')
    assert.equal(league.status, 200)
    assert.match(await league.text(), /SF HN-Biberach 1/)
    assert.equal((await request('/api/teams/mannschaft-1')).status, 200)
    assert.equal(directoryReads, 2)
    assert.equal(leagueReads, 2)

    const pulse = await request('/api/club-pulse')
    assert.equal(pulse.status, 200)
    const results = await pulse.json()
    assert.equal(results.configuredTeams, 6)
    assert.equal(results.availableTeams, 6)
    assert(results.recentMatches.some(({ team, match }) =>
      team.path === '/mannschaften/mannschaft-1' && team.title === '1. Mannschaft' && match.result === '3,5 : 4,5'))
    assert.equal(directoryReads, 2)
    assert.equal(leagueReads, 12)
    const warmPulse = await request('/api/club-pulse')
    assert.equal(warmPulse.status, 200)
    assert.deepEqual((await warmPulse.json()).recentMatches, results.recentMatches)
    assert.equal(directoryReads, 2)
    assert.equal(leagueReads, 12)

    const calendarRequest = { method: 'POST', headers: { 'origin': review, 'sec-fetch-site': 'same-origin' } }
    assert.equal((await request('/api/calendar-preview', calendarRequest, production)).status, 404)
    assert.equal(calendarReads, 0)
    const agenda = await request('/api/calendar-preview', calendarRequest)
    assert.equal(agenda.status, 200)
    assert.equal((await agenda.json()).events[0].title, 'Lokaler Testtermin')
    assert.equal(calendarReads, 1)
    const productionAgenda = await request('/api/calendar-preview', {
      method: 'POST',
      headers: { 'origin': production, 'sec-fetch-site': 'same-origin' },
    }, production)
    assert.equal(productionAgenda.status, 200)
    assert.equal((await productionAgenda.json()).events[0].title, 'Lokaler Testtermin')
    assert.equal(calendarReads, 1)

    for (const [path, method] of [
      ['/_studio', 'GET'],
      ['/__nuxt_studio/auth/session', 'GET'],
      ['/__nuxt_studio/auth/github', 'GET'],
      ['/__nuxt_studio/auth/session', 'DELETE'],
      ['/__nuxt_studio/medias/test.png', 'PUT'],
    ]) {
      const r = await request(path, { method })
      assert.equal(r.status, 404, path)
      assert(!r.headers.has('set-cookie'), path)
      await r.arrayBuffer()
    }
    for (const entry of archive) {
      const redirect = await request(entry.path)
      assert.equal(redirect.status, 302)
      const response = await request(redirect.headers.get('location'))
      assert.equal(response.status, 200)
      assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), entry.sha256)
    }
    if (db && kv) {
      const tables = await db.prepare('SELECT name FROM sqlite_master WHERE type = \'table\' ORDER BY name').all()
      assert.deepEqual(tables.results, [{ name: 'review_canary' }])
      assert.equal(await db.prepare('SELECT value FROM review_canary').first('value'), 'must stay local')
      assert.deepEqual((await kv.list()).keys.map(key => key.name), ['review-canary'])
      assert.equal(await kv.get('review-canary'), 'must stay local')
    }
    console.log(`Isolated Worker passed public content, agenda, league, Studio, and OG with ${injected ? 'injected' : 'no'} production-style bindings.`)
  }
  finally {
    await worker.dispose()
  }
}
