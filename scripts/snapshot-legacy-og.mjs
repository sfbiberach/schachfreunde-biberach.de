import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { load } from 'cheerio'

const [input, sourceRevision] = process.argv.slice(2)
if (!input || !/^[a-f0-9]{40}$/.test(sourceRevision ?? '')) {
  throw new Error('Use an old production-shaped public directory and its exact source commit.')
}
const host = 'https://www.schachfreunde-biberach.de'
const knownLegacy = '/_og/s/o_58315454ce6f11a7.png'
const source = resolve(input)
const expectedPrefix = '/_og/s/'
const assets = new Map()
function htmlFiles(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? htmlFiles(join(directory, entry.name)) : entry.isFile() && entry.name.endsWith('.html') ? [join(directory, entry.name)] : [])
}
for (const html of htmlFiles(source)) {
  const page = load(readFileSync(html, 'utf8'))
  const canonical = page('link[rel=canonical]').attr('href')
  const og = page('meta[property="og:image"]').attr('content')
  if (!canonical || !og || /\bnoindex\b/i.test(page('meta[name=robots]').attr('content') ?? '')) {
    continue
  }
  const route = new URL(canonical, host)
  const asset = new URL(og, host)
  if (route.origin !== host || asset.origin !== host || !asset.pathname.startsWith(expectedPrefix)) {
    continue
  }
  if (!/^\/_og\/s\/o_[a-f0-9]{16}\.png$/.test(asset.pathname) || asset.search || asset.hash) {
    throw new Error(`Unexpected legacy OG asset: ${asset.pathname}`)
  }
  const routes = assets.get(asset.pathname) ?? new Set()
  routes.add(route.pathname)
  assets.set(asset.pathname, routes)
}
if (assets.size < 1 || assets.size > 100 || !assets.has(knownLegacy)) {
  throw new Error('Unexpected published static image inventory or missing known legacy URL.')
}

const records = [...assets].sort(([a], [b]) => a.localeCompare(b)).map(([file, routes]) => {
  const bytes = readFileSync(join(source, file.slice(1)))
  if (bytes.length > 1_000_000 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`Unexpected PNG content or size: ${file}`)
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  return { file, routes: [...routes].sort(), bytes, sha256 }
})
const total = records.reduce((sum, item) => sum + item.bytes.length, 0)
if (total > 12_000_000) {
  throw new Error('Legacy assets exceeded the finite compatibility budget.')
}
mkdirSync('public/_og/s', { recursive: true })
for (const { file, bytes } of records) {
  const target = join('public', file.slice(1))
  if (existsSync(target) && !readFileSync(target).equals(bytes)) {
    throw new Error(`Refusing to overwrite an existing different asset: ${file}`)
  }
  writeFileSync(target, bytes)
}
const manifest = { sourceRevision, totalBytes: total, assets: records.map(({ bytes, ...record }) => ({ ...record, bytes: bytes.length })) }
mkdirSync('docs', { recursive: true })
writeFileSync('docs/legacy-og-assets.json', `${JSON.stringify(manifest, null, 2)}\n`)
console.info(`Preserved ${records.length} legacy PNGs (${total} bytes).`)
