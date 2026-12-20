import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { siteSocialDimensions } from '../shared/utils/siteSocialCard'

// Both Cloudflare entries run after static asset resolution, outside Nitro's SSR hooks.
export const socialPreviewHandler = `function withSocialPreview(request, response, headers) {
  // Prerendered pages share one HTML asset. Adapt only the outgoing preview.
  if (response.status === 200 && headers.get('Content-Type')?.startsWith('text/html')) {
    headers.append('Vary', 'User-Agent')
    if (request.method === 'GET' && request.headers.get('User-Agent')?.startsWith('WhatsApp/')) {
      headers.set('Cache-Control', 'private, no-store')
      headers.delete('Content-Length')
      headers.delete('ETag')
      headers.delete('Last-Modified')
      let thumbnail
      return new HTMLRewriter()
        .on('meta[name="sfb:whatsapp"]', {
          element(tag) {
            const path = tag.getAttribute('content')
            if (path?.startsWith('/_og/')) thumbnail = path
            tag.remove()
          },
        })
        .on('meta[property^="og:image"]', {
          element(tag) {
            if (!thumbnail) return
            const property = tag.getAttribute('property')
            if (property === 'og:image') tag.setAttribute('content', new URL(thumbnail, tag.getAttribute('content')).href)
            if (property === 'og:image:alt' && thumbnail.startsWith('/_og/verein-')) tag.setAttribute('content', 'Vereinslogo der Schachfreunde Heilbronn-Biberach')
            if (property === 'og:image:width' || property === 'og:image:height')
              tag.setAttribute('content', '${siteSocialDimensions.square.width}')
          },
        })
        .transform(new Response(response.body, { headers }))
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}`

export async function installSocialPreview(serverDir: string) {
  const manifest = join(serverDir, 'wrangler.json')
  const config = JSON.parse(await readFile(manifest, 'utf8'))
  assert.equal(config.main, 'index.mjs')
  assert.equal(config.assets.binding, 'ASSETS')
  // Only public pages need the Worker before static asset delivery.
  config.assets.run_worker_first = [
    '/',
    '/blog',
    '/blog/article/*',
    '/mannschaften',
    '/mannschaften/*',
    '/spielplan',
    '/turniere',
    '/turniere/*',
    '/kontakt',
    '/impressum',
    '/datenschutz',
  ]
  config.main = 'site-entry.mjs'
  const entry = `import worker from './index.mjs'
${socialPreviewHandler}
export default {
  ...worker,
  async fetch(request, env, context) {
    const response = await worker.fetch(request, env, context)
    if (response.status !== 200 || !response.headers.get('Content-Type')?.startsWith('text/html')) return response
    return withSocialPreview(request, response, new Headers(response.headers))
  },
}
`
  await writeFile(join(serverDir, config.main), entry)
  await writeFile(manifest, `${JSON.stringify(config, null, 2)}\n`)
}
