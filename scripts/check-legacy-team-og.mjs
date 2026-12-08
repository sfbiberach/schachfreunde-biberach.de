import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash, randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from 'cheerio'

const root = fileURLToPath(new URL('../', import.meta.url))
const readJson = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'))
const rows = await readJson('docs/legacy-team-og-assets.json')
const configPath = resolve(root, '.output/server/wrangler.json')
const config = await readJson(configPath)
const outputDir = dirname(configPath)
const entrypoint = resolve(outputDir, config.main)

const require = createRequire(import.meta.url)
const requireWrangler = createRequire(require.resolve('wrangler/package.json'))
const { Miniflare, convertV4MiniflareOptions } = requireWrangler('miniflare')

const modules = [{ path: entrypoint, type: 'ESModule' }]
for (const path of await readdir(outputDir, { recursive: true })) {
  const fullPath = resolve(outputDir, path)
  if (fullPath !== entrypoint && /\.(?:mjs|js|wasm)$/.test(path)) {
    modules.push({ path: fullPath, type: path.endsWith('.wasm') ? 'CompiledWasm' : 'ESModule' })
  }
}

// Each isolate receives only explicit local bindings.
const groupFixture = await readFile(resolve(root, 'tests/fixtures/nuliga-group.html'), 'utf8')
const teamFixture = await readFile(resolve(root, 'tests/fixtures/nuliga-team.html'), 'utf8')

async function withWorker(bindings, run) {
  const worker = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1',
    port: 0,
    cf: false,
    name: config.name,
    modules,
    modulesRoot: outputDir,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    assets: {
      directory: resolve(outputDir, config.assets.directory),
      binding: config.assets.binding,
      routerConfig: { has_user_worker: true },
      assetConfig: {
        html_handling: config.assets.html_handling,
        not_found_handling: config.assets.not_found_handling,
      },
    },
    d1Databases: ['DB'],
    kvNamespaces: ['NULIGA_CACHE'],
    bindings: { NUXT_SITE_URL: 'https://www.schachfreunde-biberach.de', ...bindings },
    outboundService(request) {
      const url = new URL(request.url)
      if (url.hostname === 'svw-schach.liga.nu') {
        if (url.pathname.endsWith('/groupPage')) {
          return new Response(groupFixture, { headers: { 'content-type': 'text/html' } })
        }
        if (url.pathname.endsWith('/teamPortrait')) {
          return new Response(teamFixture, { headers: { 'content-type': 'text/html' } })
        }
      }
      return new Response('Outbound requests are disabled in this test', { status: 503 })
    },
  }))
  try {
    const base = await worker.ready
    await run((path, method = 'GET') => {
      const url = new URL(path, base)
      assert.equal(url.origin, base.origin)
      return fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(15_000) })
    })
  }
  finally {
    await worker.dispose()
  }
}

async function png(response) {
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') || '', /^image\/png/)
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  return bytes
}

const sample = rows[0]
const changed = sample.path.replace(/,s_./, match => match.endsWith('A') ? ',s_B' : ',s_A')
assert.notEqual(changed, sample.path)
const outsideAllowlist = [
  [changed, 'GET'],
  [`${sample.path}?unrelated=1`, 'GET'],
  [sample.path, 'POST'],
]

async function avoidsArchive(response) {
  assert(!response.headers.get('location')?.startsWith('/_og/legacy-team/'))
  await response.arrayBuffer()
}

await withWorker({}, async (get) => {
  for (const { route, path, filename, bytes, sha256 } of rows) {
    const target = `/_og/legacy-team/${filename}`
    for (const method of ['GET', 'HEAD']) {
      const response = await get(path, method)
      assert.equal(response.status, 302, route)
      assert.equal(response.headers.get('location'), target, route)
      assert.equal((await response.arrayBuffer()).byteLength, 0, route)
    }
    const body = await png(await get(target))
    assert.equal(body.length, bytes, route)
    assert.equal(createHash('sha256').update(body).digest('hex'), sha256, route)
    console.log('PASS', route, 'GET/HEAD redirect and archived PNG SHA-256 without a secret')
  }

  for (const [path, method] of outsideAllowlist) {
    await avoidsArchive(await get(path, method))
  }
  console.log('PASS non-archive requests do not receive archived PNGs')
})

const fixtureKey = randomBytes(32).toString('hex')
const signatureModule = new URL('./runtime/shared/urlEncoding.js', import.meta.resolve('nuxt-og-image'))
const { buildOgImageUrl, extractEncodedSegment, parseOgImageUrl, verifyOgImageSignature } = await import(signatureModule.href)

await withWorker({ NUXT_OG_IMAGE_SECRET: fixtureKey }, async (get) => {
  const page = await get(sample.route)
  assert.equal(page.status, 200)
  const html = load(await page.text())
  const metaImage = new URL(html('meta[property="og:image"]').attr('content'))
  let imageURL = metaImage
  if (metaImage.pathname.startsWith('/_og/s/')) {
    await png(await get(metaImage.pathname))
    const fixture = parseOgImageUrl(sample.path)
    const signed = buildOgImageUrl(fixture.options, fixture.extension, false, undefined, fixtureKey)
    imageURL = new URL(signed.url, metaImage)
  }
  assert.match(imageURL.pathname, /^\/_og\/d\//)
  const signature = /(?:,|%2C)s_[^./]+(?=\.png$)/i
  assert(signature.test(imageURL.pathname), 'The runtime fixture must carry a dynamic PNG signature')
  const signedPath = imageURL.pathname + imageURL.search
  const encoded = extractEncodedSegment(imageURL.pathname, 'png')
  const separator = encoded.lastIndexOf(',s_')
  assert(separator > 0)
  assert(verifyOgImageSignature(encoded.slice(0, separator), encoded.slice(separator + 3), fixtureKey))
  const tampered = imageURL.pathname.replace(/((?:,|%2C)s_)./i, (match, prefix) => prefix + (match.endsWith('A') ? 'B' : 'A')) + imageURL.search
  const invalid = await get(tampered)
  assert.equal(invalid.status, 403)
  assert.match(await invalid.text(), /Invalid URL signature/)
  const unsigned = await get(imageURL.pathname.replace(signature, '') + imageURL.search)
  assert.equal(unsigned.status, 403)
  assert.match(await unsigned.text(), /Missing URL signature/)
  await png(await get(signedPath))
  for (const [path, method] of outsideAllowlist) {
    const response = await get(path, method)
    assert(response.status >= 400, `Unexpected status ${response.status} for non-archive request`)
    await avoidsArchive(response)
  }
  console.log('PASS runtime-signed PNG with fixture secret; missing and invalid signatures rejected')
})
