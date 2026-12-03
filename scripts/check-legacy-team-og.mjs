import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import process from 'node:process'

const rows = JSON.parse(await readFile('docs/legacy-team-og-assets.json', 'utf8'))
const base = new URL(process.argv[2] ?? 'http://127.0.0.1:39163')
assert(base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Use a local Worker URL')
async function get(path, method = 'GET') {
  return fetch(new URL(path, base), { method, signal: AbortSignal.timeout(10000), redirect: 'manual' })
}
for (const { route, path, filename, sha256 } of rows) {
  const target = `/_og/legacy-team/${filename}`
  assert.match(target, /^\/_og\/legacy-team\/[a-f0-9]{64}\.png$/)
  for (const method of ['GET', 'HEAD']) {
    const redirect = await get(path, method)
    assert.equal(redirect.status, 302, route)
    assert.equal(redirect.headers.get('location'), target, route)
  }
  const r = await get(target)
  assert.equal(r.status, 200, route)
  assert.match(r.headers.get('content-type'), /^image\/png/, route)
  assert.equal(createHash('sha256').update(new Uint8Array(await r.arrayBuffer())).digest('hex'), sha256, route)
  const head = await get(target, 'HEAD')
  assert.equal(head.status, 200, route)
  assert.match(head.headers.get('content-type'), /^image\/png/, route)
  console.log('PASS', route, 'exact GET/HEAD redirect to archived hash')
}
const known = rows[0].path
const algo = (known.at(-5) === 'A' ? 'B' : 'A')
const wrong = known.slice(0, -5) + algo + known.slice(-4)
for (const [path, method] of [[wrong, 'GET'], [`${known}?unrelated=1`, 'GET'], [known, 'POST']]) {
  const r = await get(path, method)
  assert(r.status >= 400 && r.status < 500, 'must reject altered or unsupported request')
  assert(!/^image\/png/.test(r.headers.get('content-type') || ''))
  console.log('DENIED', method, r.status)
}
