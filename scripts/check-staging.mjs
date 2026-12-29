import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import process from 'node:process'
import { load } from 'cheerio'
import { chromium } from 'playwright'

const origin = 'https://schachfreunde-biberach-de-staging.sf-hnbiberach.workers.dev'
const server = resolve('.output/server')
const config = JSON.parse(await readFile(resolve(server, 'wrangler.json'), 'utf8'))
assert.equal(config.name, 'schachfreunde-biberach-de-staging')
assert.equal(config.workers_dev, true)
assert.equal(config.assets.run_worker_first, true)
assert.equal(config.main, 'staging-entry.mjs')
assert.equal(config.preview_urls, false)
assert.equal(config.routes, undefined)

const require = createRequire(import.meta.url)
const { Miniflare, convertV4MiniflareOptions } = createRequire(require.resolve('wrangler/package.json'))('miniflare')
const leagueBase = '/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa'
const team = await readFile('tests/fixtures/nuliga-team.html', 'utf8')
const groupWithClubTeams = `<h1>Württemberg 2026/27</h1><table>
  <tr><th>Rang</th><th>Mannschaft</th><th>Sp</th><th>MP</th><th>BP</th></tr>
  ${[3, 5, 6, 7, 2, 8, 9, 4, 10, 1].map((n, index) => {
    const name = n <= 4 ? `SF HN-Biberach ${n}` : `Beispielverein ${n}`
    return `<tr><td>${index + 1}</td><td><a title="Mannschaftsportrait" href="${leagueBase}/teamPortrait?teamtable=${100 + n}&amp;group=4211">${name}</a></td>
      <td>4</td><td>4</td><td>16,0</td></tr>`
  }).join('')}
</table>`
const calendar = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//SFB//Staging smoke test//DE',
  'BEGIN:VEVENT',
  'UID:staging-agenda-fixture',
  `DTSTART;VALUE=DATE:${new Date(Date.now() + 86400000).toISOString().slice(0, 10).replaceAll('-', '')}`,
  'SUMMARY:Lokaler Testtermin',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')
let calendarReads = 0
let leagueReads = 0
const worker = new Miniflare(convertV4MiniflareOptions({
  name: config.name,
  cf: false,
  port: 0,
  modulesRoot: server,
  modules: [config.main, ...(await readdir(server, { recursive: true }))
    .filter(file => file !== config.main && /\.(?:mjs|js|wasm)$/.test(file))]
    .map(path => ({ path: resolve(server, path), type: path.endsWith('.wasm') ? 'CompiledWasm' : 'ESModule' })),
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  assets: {
    binding: 'ASSETS',
    directory: resolve(server, config.assets.directory),
    routerConfig: { has_user_worker: true, invoke_user_worker_ahead_of_assets: true },
  },
  d1Databases: { DB: 'local-staging-db' },
  kvNamespaces: { NULIGA_CACHE: 'local-staging-kv' },
  outboundService(request) {
    const url = new URL(request.url)
    if (url.hostname === 'calendar.google.com') {
      calendarReads++
      return new Response(calendar, { headers: { 'content-type': 'text/calendar' } })
    }
    if (url.hostname !== 'svw-schach.liga.nu') {
      return new Response(null, { status: 503 })
    }
    leagueReads++
    if (url.pathname.endsWith('/clubTeams')) {
      return new Response(`<table><tr><td>Mannschaft 1</td><td><a href="${leagueBase}/groupPage?championship=W%C3%9C+26%2F27&group=5863">OL</a></td></tr></table>`)
    }
    if (url.pathname.endsWith('/championshipArchive')) {
      const years = ['24%2F25', '25%2F26'].map(year => `<a href="${leagueBase}/leaguePage?championship=W%C3%9C+${year}">WÜ</a>`)
      return new Response(`<table class="matrix"><tr><td>${years.join('')}</td></tr></table>`)
    }
    if (url.pathname.endsWith('/clubMeetings')) {
      if (url.searchParams.get('searchTimeRangeFrom') === '01.07.2024') {
        return new Response(null, { status: 503 })
      }
      return new Response(`<table class="result-set"><tr><td></td><td>01.10.2025</td>${'<td></td>'.repeat(4)}
        <td>OL WÜ</td><td>SF HN-Biberach 2</td><td>Gast 1</td>
        <td><a title="Spielbericht" href="${leagueBase}/clubMeetingReport?championship=W%C3%9C+25%2F26&group=4211&club=11740">4:4</a></td></tr></table>`)
    }
    // The stored portrait belongs to 2025/26. Keep that season for the archive
    // and supply actual in-season match dates for the current schedule.
    const portrait = url.searchParams.get('group') === '4211'
      ? team
      : team.replace('2025/26', '2026/27').replace('28.09.2025', '27.09.2026').replace('19.10.2025', '18.10.2026')
    const fixture = url.pathname.endsWith('/groupPage')
      ? groupWithClubTeams
      : portrait.replaceAll('SF HN-Biberach 1', `SF HN-Biberach ${Number(url.searchParams.get('teamtable')) - 100}`)
    return new Response(fixture.replaceAll('group=4211', `group=${url.searchParams.get('group')}`), {
      headers: { 'content-type': 'text/html' },
    })
  },
}))
async function checkTeamTables(page, width) {
  const touch = width < 640 ? await page.context().newCDPSession(page) : null
  await page.goto(`${origin}/mannschaften`)
  const links = page.locator('main section:is([aria-label="Erwachsene"], [aria-label="Jugend"]) a[href^="/mannschaften/"]')
  await links.first().getByText('10. Platz', { exact: true }).waitFor()
  // Nuxt restores history entries with coordinates and no explicit scroll behavior.
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto')
  const paths = await links.evaluateAll(items => items.map(item => item.pathname))
  assert.equal(new Set(paths).size, 6)
  assert.equal(await links.getByText('von 10', { exact: true }).count(), 6)
  assert.equal(await links.getByText('1. Platz', { exact: true }).count(), 1)
  const description = await links.first().evaluate(link => link.ariaDescribedByElements.map(el => el.textContent).join(' '))
  assert.equal(description.split('10. Platz von 10 Teams').length, 2)
  assert.match(description, /4 Spiele gespielt/)
  assert.doesNotMatch(description, /\bMP\b|Mannschaftspunkt/)
  assert.equal(await page.locator('main').getByText(/\bMP\b|Mannschaftspunkt/).count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  for (const path of paths) {
    await links.and(page.locator(`[href="${path}"]`)).click()
    await page.waitForURL(origin + path)
    for (const [tab, heading, last] of [
      ['Spiele', 'matches', 'Ergebnis'],
      ['Aufstellung', 'lineup', 'Brettpunkte'],
      ['Tabelle', 'standings', 'BP'],
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click()
      const region = page.locator(`[role="region"][aria-labelledby="${heading}-heading"]`)
      await region.getByRole('columnheader', { name: last, exact: true }).waitFor()
      assert.equal(await region.getAttribute('tabindex'), '0')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, path)
      if (heading === 'matches') {
        const headers = region.getByRole('columnheader')
        await headers.first().and(region.getByRole('columnheader', { name: 'Runde', exact: true })).waitFor()
        assert.deepEqual((await headers.allInnerTexts()).slice(1), ['Termin', 'Begegnung', 'Ergebnis'])
        const row = region.locator('tbody tr').first()
        assert.equal((await row.locator('td').first().textContent()).trim(), '1')
        assert.doesNotMatch(await row.locator('td').nth(1).textContent(), /Rd\./)
      }
      if (heading === 'standings') {
        const question = page.getByText('Was bedeuten MP und BP?', { exact: true })
        assert.equal(await question.isVisible(), Boolean(touch))
        if (touch) {
          await region.getByRole('columnheader', { name: 'Spiele', exact: true }).waitFor()
          const explanation = page.locator('details > p').filter({ hasText: 'Mannschaftspunkte' })
          assert(!await explanation.isVisible())
          await question.tap()
          await explanation.waitFor()
          assert.match(await explanation.textContent(), /2 Mannschaftspunkte für einen Sieg, 1 für ein Remis und 0 für eine Niederlage/)
          assert.equal(await page.locator('dd:visible').filter({ hasText: 'Brettpunkte' }).count(), 0)
        }
      }
      const overflow = await region.evaluate(el => el.scrollWidth - el.clientWidth)
      if (!touch) {
        assert.equal(overflow, 0)
        continue
      }
      assert(overflow > 0)
      await region.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const rect = await region.boundingBox()
      const y = Math.round(rect.y + 64)
      // Dispatch a swipe through Chromium's gesture recognizer.
      for (let step = 0; step <= 8; step++) {
        const x = Math.round(rect.x + rect.width * (0.9 - step / 10))
        await touch.send('Input.dispatchTouchEvent', { type: step ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] })
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForFunction(el => el.scrollLeft + el.clientWidth >= el.scrollWidth - 1, await region.elementHandle())
      assert.equal(await page.evaluate(() => window.scrollX), 0)
      if (heading === 'standings') {
        await page.getByText('Was bedeuten MP und BP?', { exact: true }).tap()
        assert.equal(await page.locator('details[open]').count(), 0)
      }
    }
    await page.goto(`${origin}/mannschaften`)
  }
  await touch?.detach()
  console.log(`PASS ${width}px: six team pages, schedule, lineup and standings`)
}

const request = (path, init) => worker.dispatchFetch(`${origin}${path}`, { redirect: 'manual', ...init })

try {
  for (const host of ['www.schachfreunde-biberach.de', 'old-schachfreunde-biberach-de-staging.sf-hnbiberach.workers.dev']) {
    for (const path of ['/', '/favicon.ico', '/api/club-pulse']) {
      const rejected = await worker.dispatchFetch(`https://${host}${path}`)
      assert.equal(rejected.status, 404, `${host}${path}`)
      assert.equal(rejected.headers.get('x-robots-tag'), 'noindex, nofollow')
    }
  }
  assert.equal(leagueReads, 0)
  const staticAsset = await request('/pwa-64x64.png')
  assert.equal(staticAsset.status, 200)
  assert.equal(staticAsset.headers.get('x-robots-tag'), 'noindex, nofollow')
  console.log('PASS only the stable staging host serves HTML, assets and APIs; noindex on static assets')
  const db = await worker.getD1Database('DB')
  assert.equal((await db.prepare('SELECT name FROM sqlite_master WHERE name LIKE \'_content_%\'').all()).results.length, 0)
  const coldPreview = await (await request('/api/league/positions?fixtures=cached')).json()
  assert.equal(coldPreview.complete, false)
  assert.equal(leagueReads, 0, 'The HTML preview must not contact nuLiga on a cache miss')
  const firstPreview = await request('/api/league/positions?fixtures=1')
  assert.equal(firstPreview.status, 200)
  assert(leagueReads > 0, 'A direct team directory visit must fill an empty cache')
  const pulse = await request('/api/club-pulse')
  assert.equal(pulse.status, 200, (await pulse.clone().text()).slice(0, 220))
  assert.equal((await pulse.json()).availableTeams, 6)
  assert((await db.prepare('SELECT count(*) AS total FROM _content_team').first()).total >= 6)
  const kv = await worker.getKVNamespace('NULIGA_CACHE')
  assert((await kv.list()).keys.length > 0)
  const reads = leagueReads
  assert(reads > 0)
  assert.equal((await request('/api/club-pulse')).status, 200)
  const summary = await (await request('/api/club-pulse?view=summary')).json()
  assert.equal(summary.availableTeams, 6)
  assert(Array.isArray(summary.week.fixtures))
  assert(!('recentMatches' in summary || 'resultWindow' in summary))
  assert.equal(leagueReads, reads)

  const seasonsPath = '/api/league/seasons?team=mannschaft-2'
  for (let visit = 0; visit < 2; visit++) {
    assert.deepEqual(await (await request(seasonsPath)).json(), { seasons: ['2025/26'], partial: true })
    assert.equal(leagueReads, reads + 3, 'Only the directory and two season listings, no team portraits')
  }
  const historical = await (await request('/api/teams/mannschaft-2?season=2025%2F26')).json()
  assert.equal(new URL(historical.groupUrl).searchParams.get('group'), '4211')
  assert.equal(leagueReads, reads + 5, 'Only fetch the selected group and portrait')
  console.log('PASS partial season directory, warm reuse and lazy historical group URL')

  const home = await request('/')
  assert.equal(home.status, 200)
  assert.match(home.headers.get('x-robots-tag') || '', /noindex/i)
  const html = load(await home.text())
  assert.match(html('meta[name="robots"]').attr('content') || '', /noindex/i)
  assert.equal(new URL(html('link[rel="canonical"]').attr('href')).origin, origin)
  assert.equal(html('#mobile-tournament-highlight').length, html('.pulse-tournament').length)
  assert.equal(html('#mobile-match-results, #desktop-match-results').length, 0)
  const directory = load(await (await request('/mannschaften')).text())
  assert.match(directory('section[aria-label="Erwachsene"]').text(), /10\. Platz/)
  assert.equal(leagueReads, reads + 5, 'Rendering the directory must only read the cache')
  assert.equal(directory('main h1').text().trim(), 'Mannschaften')
  assert.equal(directory('footer a[href="/mannschaften"]').text().trim(), 'Mannschaften')
  assert.equal(directory('main a[href="/spielplan"]').text().trim(), 'Spielplan')
  assert.equal(directory('footer a[href="/spielplan"]').length, 1)
  const beforePreview = leagueReads
  const preview = await (await request('/api/league/positions?fixtures=preview')).json()
  assert(Array.isArray(preview.games))
  assert.equal(leagueReads, beforePreview, 'A warm team directory visit must reuse cached league data')
  assert.equal(directory('#schedule-title').length, 0)
  const schedule = await request('/spielplan?week=2026-12-07')
  assert.equal(schedule.status, 200)
  assert.match(schedule.headers.get('x-robots-tag') || '', /noindex/i)
  const plan = load(await schedule.text())
  assert.equal(plan('h1').text().trim(), 'Spielplan')
  assert.equal(new URL(plan('link[rel=canonical]').attr('href')).pathname, '/spielplan')
  const filter = plan('[role="combobox"][aria-label="Mannschaft filtern"]')
  assert.equal(filter.length, 1)
  assert.equal(filter.text().trim(), 'Alle Mannschaften')
  assert.equal(filter.attr('aria-expanded'), 'false')
  assert.match((await request('/api/club-pulse')).headers.get('x-robots-tag') || '', /noindex/i)
  assert.equal((await request('/__nuxt_studio/auth/session')).status, 404)
  assert.equal((await request('/__nuxt_studio/auth/github')).status, 404)
  assert.equal((await request('/api/calendar-preview', { method: 'POST', headers: { origin: 'https://other.example' } })).status, 404)
  assert.equal(calendarReads, 0)
  const calendarRequest = { method: 'POST', headers: { origin } }
  const [training, agenda] = await Promise.all([
    request('/api/calendar-preview?view=training', calendarRequest),
    request('/api/calendar-preview', calendarRequest),
  ])
  assert.equal(training.status, 200)
  assert.deepEqual((await training.json()).events, [], 'The all-day event is only for the full agenda')
  assert.equal(agenda.status, 200)
  assert.equal((await agenda.json()).events[0].title, 'Lokaler Testtermin')
  assert.equal(calendarReads, 1)
  const [sample] = JSON.parse(await readFile('docs/legacy-team-og-assets.json', 'utf8'))
  const teamPage = await request(sample.route)
  assert.equal(teamPage.status, 200)
  const teamHtml = load(await teamPage.text())
  const imageURL = new URL(teamHtml('meta[property="og:image"]').attr('content'))
  assert.match(imageURL.pathname, /^\/_og\/d\//)
  const signature = /(?:,|%2C)s_[^./]+(?=\.png$)/i
  assert(signature.test(imageURL.pathname), 'The runtime fixture must carry a dynamic PNG signature')
  const signedPath = imageURL.pathname + imageURL.search
  const tampered = imageURL.pathname.replace(/((?:,|%2C)s_)./i, (match, prefix) => prefix + (match.endsWith('A') ? 'B' : 'A')) + imageURL.search
  const invalid = await request(tampered)
  assert.equal(invalid.status, 403)
  assert.match(await invalid.text(), /Invalid URL signature/)
  const unsigned = await request(imageURL.pathname.replace(signature, '') + imageURL.search)
  assert.equal(unsigned.status, 403)
  assert.match(await unsigned.text(), /Missing URL signature/)
  const image = await request(signedPath)
  assert.equal(image.status, 200)
  assert.match(image.headers.get('content-type') || '', /^image\/png/)
  await image.arrayBuffer()
  const squareUrls = new Set()
  for (const path of [
    '/spielplan',
    '/mannschaften',
    '/blog',
    '/',
    '/turniere',
    '/kontakt',
    ...['1', '2', '3', '4', 'jugend-1', 'jugend-2'].map(id => `/mannschaften/mannschaft-${id}`),
  ]) {
    for (const agent of ['WhatsApp/2.22.20.72 A', 'Discordbot/2.0']) {
      const square = agent.startsWith('WhatsApp/')
      const response = await request(path, { headers: { 'User-Agent': agent } })
      assert.match(response.headers.get('vary') || '', /user-agent/i)
      if (square) {
        assert.match(response.headers.get('cache-control') || '', /no-store/)
      }
      const page = load(await response.text())
      const preview = page('meta[property="og:image"]')
      assert.equal(preview.length, 1)
      const url = new URL(preview.attr('content'))
      assert.equal(url.origin, origin)
      // OG v7 emits static assets for prerendered pages and signs SSR routes.
      if (url.pathname.startsWith('/_og/d/')) {
        assert(signature.test(url.pathname), path)
      }
      else {
        assert.match(url.pathname, /^\/_og\/s\/o_[a-f0-9]+\.png$/, path)
      }
      assert.match(response.headers.get('x-robots-tag') || '', /noindex/i, path)
      assert.equal(new URL(page('link[rel="canonical"]').attr('href')).href, origin + path)
      assert.equal(new URL(page('meta[property="og:url"]').attr('content')).href, origin + path)
      if (square) {
        assert(!squareUrls.has(url.href), `Shared WhatsApp thumbnail for ${path}`)
        squareUrls.add(url.href)
        const alt = page('meta[property="og:image:alt"]').attr('content')
        assert(alt?.includes('Schachfreunde Heilbronn-Biberach'))
        if (path.startsWith('/mannschaften/')) {
          assert(alt.startsWith(page('meta[property="og:title"]').attr('content')))
        }
      }
      const png = await request(url.pathname + url.search)
      assert.equal(png.status, 200)
      assert.match(png.headers.get('content-type') || '', /^image\/png/)
      const bytes = Buffer.from(await png.arrayBuffer())
      const dimensions = ['width', 'height'].map(key => Number(page(`meta[property="og:image:${key}"]`).attr('content')))
      assert.deepEqual(dimensions, square ? [1080, 1080] : [1200, 630])
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], dimensions)
      if (square) {
        assert(bytes.length < 600_000)
      }
    }
  }
  console.log('PASS isolated WhatsApp and standard previews')
  console.log('PASS staging-signed PNG, unsigned and invalid signatures rejected')
  console.log('PASS empty local D1 bootstrapped snapshot; six league fixtures, isolated KV reuse, noindex, Studio disabled, same-origin calendar')

  for (const [legacy, canonical] of [
    ['/vergleich/startseite', '/'],
    ['/vergleich/mannschaften/?tab=standings', '/mannschaften?tab=standings'],
    ['/blog/archiv?year=2013', '/chronik?year=2013'],
    ['/blog/archiv/quellen/ausgabe-2013-04-22', '/chronik/quellen/ausgabe-2013-04-22'],
    ['/blog/archiv/berichte/ergebnisse-7-biber-jugend-cup', '/chronik/berichte/ergebnisse-7-biber-jugend-cup'],
  ]) {
    const response = await request(legacy)
    assert.equal(response.status, 308, legacy)
    assert.equal(new URL(response.headers.get('location'), origin).href, origin + canonical, legacy)
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  }
  const archiveIndex = await request('/chronik')
  assert.equal(archiveIndex.status, 200)
  assert.equal(archiveIndex.headers.get('x-robots-tag'), 'noindex, nofollow')
  const archiveReport = await request('/chronik/berichte/ergebnisse-7-biber-jugend-cup')
  assert.equal(archiveReport.status, 200)
  assert.match(await archiveReport.text(), /Altersklasse U8/)
  assert.equal((await request('/chronik/berichte/erwachsenen-schachkurs-am-27-10')).status, 404)
  assert.equal((await request('/blog/article/ergebnisse-7-biber-jugend-cup')).status, 404)
  let archiveReports = []
  if (process.env.SFB_TEST_ARCHIVE_EDITORIAL === '1') {
    const pdf = await request('/chronik/quellen/ausgabe-2011-04-11')
    assert.equal(pdf.status, 200)
    assert.match(await pdf.text(), /2011\.pdf#page=26/)
    const web = await request('/chronik/quellen/unterlaender-schachtage-2022')
    assert.equal(web.status, 200)
    assert.match(await web.text(), /https:\/\/www\.unterlaender-schachtage\.de\/aktuelles\//)
    const sourceCount = await db.prepare('SELECT count(*) AS total FROM _content_archiveSource').first()
    const reportCount = await db.prepare('SELECT count(*) AS total FROM _content_archiveReport').first()
    const sourceFiles = await readdir('content/archiv/quellen', { recursive: true })
    assert.equal(sourceCount.total, sourceFiles.filter(file => file.endsWith('.md')).length)
    assert.equal(reportCount.total, 25)
    const { results: archiveSources } = await db.prepare('SELECT path, title, date FROM _content_archiveSource ORDER BY path').all()
    archiveReports = (await db.prepare('SELECT path, title, date FROM _content_archiveReport ORDER BY path').all()).results
    const routes = [...archiveSources, ...archiveReports]
    for (let index = 0; index < routes.length; index += 6) {
      await Promise.all(routes.slice(index, index + 6).map(async (item) => {
        const response = await request(item.path)
        assert.equal(response.status, 200, item.path)
        assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow', item.path)
        const $ = load(await response.text())
        assert.equal($('h1').first().text().trim(), item.title, item.path)
        assert.equal($('time').first().attr('datetime'), item.date, item.path)
      }))
    }
    console.log(`PASS ${routes.length} archive routes, actual title, publication date, and noindex`)
  }
  for (const path of ['/sitemap.xml', '/api/search.json', '/blog/rss.xml']) {
    const text = await (await request(path)).text()
    assert(!text.includes('/chronik') && !text.includes('/blog/archiv'), `Chronicle exposed through ${path}`)
  }

  const browser = await chromium.launch({
    executablePath: process.env.SFB_TEST_CHROMIUM || undefined,
    args: ['--no-sandbox'],
  })
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: width < 640 })
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) {
          return route.fulfill({ status: 200, contentType: 'text/html', body: '' })
        }
        const res = await request(url.pathname + url.search, {
          method: route.request().method(),
          headers: route.request().headers(),
          body: route.request().postDataBuffer() || undefined,
        })
        const headers = Object.fromEntries(res.headers)
        delete headers['content-encoding']
        delete headers['content-length']
        await route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) })
      })
      try {
        assert.equal((await page.goto(`${origin}/#training`)).status(), 200)
        await page.getByText('Lokaler Testtermin', { exact: true }).waitFor()
        assert.equal(await page.locator('iframe[src^="https://calendar.google.com/calendar/embed"]').count(), 0)
        assert.equal(calendarReads, 1)
        assert.equal(await page.getByRole('button', { name: 'Nuxt Studio öffnen' }).count(), 0)
        if (html('#mobile-tournament-highlight').length) {
          assert.equal(await page.locator('#mobile-tournament-highlight').isVisible(), width < 1024)
          assert.equal(await page.locator('.pulse-tournament').isVisible(), width >= 1024)
        }
        await page.getByRole('link', { name: 'Zum Blog', exact: true }).first().click()
        await page.waitForURL(`${origin}/blog`)
        await page.getByRole('heading', { name: 'Blog', exact: true }).waitFor()
        const archive = page.getByRole('link', { name: 'Chronik', exact: true })
        await archive.waitFor()
        {
          await archive.click()
          await page.waitForURL(`${origin}/chronik`)
          await page.getByRole('heading', { name: 'Chronik', exact: true }).waitFor()
          await page.getByRole('group', { name: 'Themen' }).waitFor()
          await page.getByRole('combobox', { name: 'Zum Jahr springen' }).waitFor()
          const search = page.getByRole('searchbox', { name: 'Chronik durchsuchen' })
          await search.fill('7. Biber-Jugend-Cup 2017')
          await page.getByRole('link', { name: '7. Biber-Jugend-Cup 2017: Ergebnisse' }).click()
          await page.getByRole('heading', { level: 1, name: '7. Biber-Jugend-Cup 2017: Ergebnisse' }).waitFor()
          await page.getByRole('heading', { name: 'Altersklasse U8' }).waitFor()
          await page.getByText(/\d+ Min\. Lesezeit/).waitFor()
          if (width >= 1280) {
            await page.locator('[data-slot="link"]').and(page.getByRole('link', { name: 'Altersklasse U8', exact: true })).waitFor()
            await page.getByRole('button', { name: /Noch \d+ Min./ }).waitFor()
          }
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
          await page.goto(`${origin}/chronik`)
          if (process.env.SFB_TEST_ARCHIVE_EDITORIAL === '1') {
            await search.fill('Der erste Biber-Jugend-Cup')
            await page.getByRole('link', { name: 'Der erste Biber-Jugend-Cup', exact: true }).click()
            await page.getByRole('heading', { level: 1, name: 'Der erste Biber-Jugend-Cup' }).waitFor()
            assert.match(await page.getByRole('link', { name: /, S\./ }).getAttribute('href'), /2011\.pdf#page=26$/)
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
          }
          if (process.env.SFB_TEST_ARCHIVE_SOURCE === '1') {
            await search.fill('SYNTHETISCHER ARCHIVTEST')
            await page.getByRole('link', { name: 'SYNTHETISCHER ARCHIVTEST' }).click()
            await page.getByRole('heading', { level: 1, name: 'SYNTHETISCHER ARCHIVTEST' }).waitFor()
            assert.equal(await page.getByRole('link', { name: /, S\./ }).getAttribute('href'), 'https://example.invalid/synthetic-mock.pdf#page=12')
            assert.equal(await page.getByText('Autorenschaft nicht belegt').count(), 0)
            assert.equal(await page.getByText(/Min\. Lesezeit/).count(), 0)
            assert.equal(await page.getByRole('region', { name: 'Weitere Beiträge aus der Chronik' }).count(), 0)
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
          }
          console.log(`PASS browser ${width}px: archive search, detail, Markdown and local source citation`)
        }

        if (process.env.SFB_TEST_ARCHIVE_EDITORIAL === '1') {
          const teamPath = '/mannschaften/mannschaft-1'
          const blogPath = '/blog/article/sf-hn-biberach-4-sk-lauffen-4'
          const archivePath = '/chronik/quellen/stegstreckerpokal-2025-entschieden'
          const distance = (start, end) => page.evaluate(([start, end]) => {
            const from = document.querySelector(start)
            const to = document.querySelector(end)
            if (!from || !to) {
              throw new Error(`Missing detail spacing marker: ${start}, ${end}`)
            }
            return Math.round(to.getBoundingClientRect().top - from.getBoundingClientRect().bottom)
          }, [start, end])
          const description = 'main [data-slot="description"]'
          const header = 'main [data-slot="root"]:has(> [data-slot="container"] h1)'
          const paragraph = '.blog-reading-body p'
          const teamSource = 'main [data-slot="root"]:has(> [data-slot="container"] h1) a[href*="svw-schach.liga.nu"]'
          const archiveSource = 'a[href$="Nachrichten.pdf#page=9"]'

          await page.goto(origin + teamPath)
          const teamGap = await distance(description, teamSource)
          assert(teamGap > 0, 'The team page provides an after-description gap')
          await page.goto(origin + blogPath)
          const readingGap = await distance(header, paragraph)
          const readingClass = await page.locator('.blog-reading-body').getAttribute('class')
          await page.getByText(/\d+ Min\. Lesezeit/).waitFor()
          await page.goto(origin + archivePath)
          assert.equal(await distance(description, archiveSource), teamGap)
          const breadcrumbs = page.locator('[data-slot="headline"] nav:visible')
          await breadcrumbs.getByRole('link', { name: 'Chronik', exact: true }).waitFor()
          assert.equal(await breadcrumbs.getByRole('link', { name: 'Chronik', exact: true }).getAttribute('href'), '/chronik')
          assert.match(await breadcrumbs.locator('[aria-current="page"]').textContent(), /Stegstreckerpokal/)
          assert.equal(await page.getByText('Zum historischen Archiv', { exact: true }).count(), 0)
          assert.equal(await breadcrumbs.getByRole('link', { name: 'Blog', exact: true }).count(), 0)
          assert.equal(await distance(header, paragraph), readingGap)
          assert.equal(await page.locator('.blog-reading-body').getAttribute('class'), readingClass)
          await page.getByText(/\d+ Min\. Lesezeit/).waitFor()
          if (width >= 1280) {
            await page.getByRole('complementary', { name: 'Lesefortschritt' }).getByRole('button', { name: /Noch \d+ Min./ }).waitFor()
          }
          await page.locator('.blog-reading-body').evaluate(body => window.scrollTo({ top: body.getBoundingClientRect().bottom + window.scrollY, behavior: 'instant' }))
          await page.getByRole('button', { name: 'Artikelende, nach oben' }).waitFor()

          if (width === 390) {
            await page.setViewportSize({ width: 320, height: 900 })
            const wrap = await page.locator(archiveSource).evaluate((link) => {
              const label = link.querySelector('[data-slot="label"]')
              if (!label) {
                throw new Error('Missing archive source label')
              }
              label.textContent = 'SehrLangeQuellenbezeichnungOhneTrennzeichen'.repeat(4)
              const range = document.createRange()
              range.selectNodeContents(label)
              return {
                width: document.documentElement.scrollWidth,
                lines: range.getClientRects().length,
                contained: link.getBoundingClientRect().right <= document.documentElement.clientWidth,
              }
            })
            assert.equal(wrap.width, 320)
            assert(wrap.lines > 1 && wrap.contained, 'The long Page Link wraps instead of widening the page')
            await page.setViewportSize({ width, height: 900 })
          }
          console.log(`PASS browser ${width}px: shared detail spacing and bounded source links`)
        }

        // Narrow enough to exercise all three local scroll areas, even the compact schedule.
        const teamWidth = width === 390 ? 360 : width
        await page.setViewportSize({ width: teamWidth, height: 900 })
        await checkTeamTables(page, teamWidth)
        await page.setViewportSize({ width, height: 900 })

        // Wait for the hydrated schedule before opening the filter portal.
        assert.equal((await page.goto(`${origin}/spielplan`)).status(), 200)
        await page.locator('#schedule-list tbody a').first().waitFor()
        const filter = page.getByRole('combobox', { name: 'Mannschaft filtern' })
        if (width === 390) {
          await filter.tap()
        }
        else {
          await filter.click()
        }
        const options = page.getByRole('option')
        await options.first().waitFor()
        assert.deepEqual((await options.allInnerTexts()).map(label => label.trim()), [
          'Alle Mannschaften',
          '1. Mannschaft',
          '2. Mannschaft',
          '3. Mannschaft',
          '4. Mannschaft',
          '1. Jugendmannschaft',
          '2. Jugendmannschaft',
        ])
        await page.keyboard.press('Escape')

        assert.equal((await page.goto(`${origin}/kontakt`)).status(), 200)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
        console.log(`PASS browser ${width}px: /#training, calendar agenda, /blog navigation, /kontakt`)
        if (width === 390 && archiveReports.length) {
          const imageFailures = []
          for (const item of archiveReports) {
            assert.equal((await page.goto(new URL(item.path, origin).href)).status(), 200, item.path)
            await page.getByRole('heading', { level: 1, name: item.title }).waitFor()
            assert(await page.locator('.blog-reading-body').textContent(), item.path)
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, item.path)
            const images = page.locator('.blog-reading-body img')
            for (const image of await images.all()) {
              await image.scrollIntoViewIfNeeded()
              const broken = await image.evaluate((img) => {
                const shown = img.currentSrc || img.src
                return shown && new URL(shown).origin === location.origin && img.complete && !img.naturalWidth ? shown : ''
              })
              if (broken) {
                imageFailures.push(`${item.path}: ${broken}`)
              }
            }
          }
          assert.deepEqual(imageFailures, [], 'Broken same-origin embedded archive images')
          console.log(`PASS 390px mobile layout and same-origin images on ${archiveReports.length} native archived reports`)
        }
      }
      finally {
        await page.close()
      }
    }
  }
  finally {
    await browser.close()
  }
}
finally {
  await worker.dispose()
}
