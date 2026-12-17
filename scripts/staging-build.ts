import assert from 'node:assert/strict'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { siteSocialDimensions } from '../shared/utils/siteSocialCard'
import { archiveRoutes, isArchiveBuild } from './historical-archive'

const stageOrigin = 'https://schachfreunde-biberach-de-staging.sf-hnbiberach.workers.dev'
const stageWorker = 'schachfreunde-biberach-de-staging'
const d1Format = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const kvFormat = /^[\da-f]{32}$/i

function resourceId(env: NodeJS.ProcessEnv, name: string, format: RegExp) {
  const value = env[name]?.trim().toLowerCase()
  if (!value || !format.test(value) || /^([\da-f])\1*$/.test(value.replaceAll('-', ''))) {
    throw new Error(`Set ${name} to a verified Cloudflare resource ID.`)
  }
  return value
}

export function readStagingConfig(env: NodeJS.ProcessEnv) {
  if (env.SFB_BUILD_TARGET === undefined) {
    return
  }
  assert.equal(env.SFB_BUILD_TARGET, 'staging', 'Unknown explicit SFB_BUILD_TARGET')
  assert(isArchiveBuild(env.SFB_BUILD_TARGET, env.WORKERS_CI_BRANCH, env.WORKERS_CI), 'Staging build allowed only locally or on the dedicated staging branch')
  assert(!env.NUXT_SITE_URL || env.NUXT_SITE_URL === stageOrigin, 'Use the fixed staging origin')
  assert(!Object.keys(env).some(key =>
    (key === 'NUXT_OG_IMAGE_SECRET' || /^(?:NUXT_)?STUDIO_/.test(key)) && env[key],
  ), 'Remove ordinary OG and Studio credentials from the staging build environment')

  const d1 = resourceId(env, 'SFB_STAGING_D1_DATABASE_ID', d1Format)
  const kv = resourceId(env, 'SFB_STAGING_KV_NAMESPACE_ID', kvFormat)
  const productionD1 = resourceId(env, 'SFB_PRODUCTION_D1_DATABASE_ID', d1Format)
  const productionKv = resourceId(env, 'SFB_PRODUCTION_KV_NAMESPACE_ID', kvFormat)
  assert(d1 !== productionD1 && kv !== productionKv, 'Staging bindings must differ from production bindings')

  const signingKey = env.SFB_STAGING_OG_IMAGE_SECRET
  assert(signingKey && /^[\w-]{43,}$/.test(signingKey), 'Set SFB_STAGING_OG_IMAGE_SECRET to a fresh staging-only key')

  return {
    origin: stageOrigin,
    signingKey,
    deniedIds: [productionD1, productionKv],
    wrangler: {
      name: stageWorker,
      workers_dev: true,
      preview_urls: false,
      assets: { binding: 'ASSETS', directory: '../public', run_worker_first: true },
      d1_databases: [{ binding: 'DB', database_id: d1 }],
      kv_namespaces: [{ binding: 'NULIGA_CACHE', id: kv }],
    },
  }
}

export async function assertStagingWorker(staging: NonNullable<ReturnType<typeof readStagingConfig>>, serverDir: string) {
  const publicDir = join(serverDir, '../public')
  const config = JSON.parse(await readFile(join(serverDir, 'wrangler.json'), 'utf8'))
  for (const [key, expected] of Object.entries(staging.wrangler)) {
    const actual = key === 'assets' && typeof config.assets?.directory === 'string'
      ? { ...config.assets, directory: config.assets.directory.replaceAll('\\', '/') }
      : config[key]
    assert.deepEqual(actual, expected, `Unexpected staging manifest field: ${key}`)
  }
  assert.equal(config.main, 'index.mjs')
  const allowed = [...Object.keys(staging.wrangler), 'main', 'assets', 'compatibility_date', 'compatibility_flags', 'no_bundle', 'rules']
  assert(Object.keys(config).every(key => allowed.includes(key)), 'Unexpected routes, resources or variables in the staging manifest')

  for (const [dir, extensions, forbidden] of [
    [serverDir, /\.(?:[cm]?js|json)$/, [...staging.deniedIds, '/__nuxt_studio/auth']],
    [publicDir, /\.(?:[cm]?js|json|html|txt)$/, [...staging.deniedIds, staging.signingKey]],
  ] as const) {
    for (const file of await readdir(dir, { recursive: true })) {
      if (extensions.test(file)) {
        const contents = await readFile(join(dir, file), 'utf8')
        assert(!forbidden.some(value => contents.includes(value)), `Non-staging data found in ${file}`)
      }
    }
  }
  // Enforce the canonical origin before Nitro can dispatch even a static asset.
  // Wrangler's run_worker_first ensures every public request passes this entry.
  const entry = `import worker from './index.mjs'
export default {
  async fetch(request, env, context) {
    const url = new URL(request.url)
    const { origin, pathname } = url
    const path = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
    let response
    if (origin !== ${JSON.stringify(staging.origin)}) {
      response = new Response(null, { status: 404 })
    }
    else if ((request.method === 'GET' || request.method === 'HEAD')
      && (path === '/vergleich/startseite' || path === '/vergleich/mannschaften')) {
      url.pathname = path === '/vergleich/startseite' ? '/' : '/mannschaften'
      response = Response.redirect(url, 308)
    }
    else if ((request.method === 'GET' || request.method === 'HEAD')
      && (pathname === '/blog/archiv' || pathname.startsWith('/blog/archiv/'))) {
      const destination = new URL(request.url)
      destination.pathname = ${JSON.stringify(archiveRoutes.index)} + pathname.slice('/blog/archiv'.length)
      response = Response.redirect(destination, 308)
    }
    else if ((request.method === 'GET' || request.method === 'HEAD')
      && (pathname === ${JSON.stringify(archiveRoutes.index)} || pathname.startsWith(${JSON.stringify(`${archiveRoutes.index}/`)}))) {
      response = await env.ASSETS.fetch(request)
    }
    else {
      response = await worker.fetch(request, env, context)
    }
    const headers = new Headers(response.headers)
    headers.set('X-Robots-Tag', 'noindex, nofollow')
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
              if (path?.startsWith('/_og/')) thumbnail = origin + path
              tag.remove()
            },
          })
          .on('meta[property^="og:image"]', {
            element(tag) {
              if (!thumbnail) return
              const property = tag.getAttribute('property')
              if (property === 'og:image') tag.setAttribute('content', thumbnail)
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
  },
}
`
  await writeFile(join(serverDir, 'staging-entry.mjs'), entry)
  await writeFile(join(serverDir, 'wrangler.json'), `${JSON.stringify({ ...config, main: 'staging-entry.mjs' }, null, 2)}\n`)
}
