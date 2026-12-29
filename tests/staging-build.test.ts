import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { assertStagingWorker, readStagingConfig } from '../scripts/staging-build'

const valid = {
  SFB_BUILD_TARGET: 'staging',
  SFB_STAGING_D1_DATABASE_ID: '12345678-1234-4234-8234-123456789abc',
  SFB_STAGING_KV_NAMESPACE_ID: '0123456789abcdef0123456789abcdef',
  SFB_PRODUCTION_D1_DATABASE_ID: '87654321-4321-4321-8321-cba987654321',
  SFB_PRODUCTION_KV_NAMESPACE_ID: 'fedcba9876543210fedcba9876543210',
  SFB_STAGING_OG_IMAGE_SECRET: 'synthetic-only-not-a-real-signing-key-12345678',
}

describe('staging build target', () => {
  it('keeps existing build modes unchanged', () => {
    expect(readStagingConfig({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' })).toBeUndefined()
    expect(readStagingConfig({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'codex/schach-ui-integration' })).toBeUndefined()
  })

  it('selects only the stable Worker URL with no Version URLs', () => {
    const config = readStagingConfig(valid)
    expect(config?.wrangler).toEqual({
      name: 'schachfreunde-biberach-de-staging',
      workers_dev: true,
      preview_urls: false,
      assets: { binding: 'ASSETS', directory: '../public', run_worker_first: true },
      d1_databases: [{ binding: 'DB', database_id: valid.SFB_STAGING_D1_DATABASE_ID }],
      kv_namespaces: [{ binding: 'NULIGA_CACHE', id: valid.SFB_STAGING_KV_NAMESPACE_ID }],
    })
  })

  it.each([
    { SFB_BUILD_TARGET: 'stage' },
    { WORKERS_CI: '1' },
    { WORKERS_CI_BRANCH: 'main' },
    { WORKERS_CI_BRANCH: 'codex/schach-ui-integration' },
    { NUXT_SITE_URL: 'https://www.schachfreunde-biberach.de' },
    { STUDIO_GITHUB_CLIENT_ID: 'placeholder' },
    { NUXT_STUDIO_GITHUB_CLIENT_SECRET: 'placeholder' },
    { NUXT_APP_SECRET: 'placeholder' },
    { NUXT_OG_IMAGE_SECRET: 'placeholder' },
    { SFB_STAGING_OG_IMAGE_SECRET: '' },
    { SFB_STAGING_D1_DATABASE_ID: '' },
    { SFB_STAGING_KV_NAMESPACE_ID: '00000000000000000000000000000000' },
    { SFB_PRODUCTION_D1_DATABASE_ID: 'not-a-uuid' },
    { SFB_PRODUCTION_KV_NAMESPACE_ID: '' },
    { SFB_STAGING_D1_DATABASE_ID: valid.SFB_PRODUCTION_D1_DATABASE_ID },
    { SFB_STAGING_KV_NAMESPACE_ID: valid.SFB_PRODUCTION_KV_NAMESPACE_ID },
  ])('rejects unsafe or incomplete configuration %o', (override) => {
    expect(() => readStagingConfig({ ...valid, ...override })).toThrow()
  })
})

describe('generated staging manifest', () => {
  const staging = readStagingConfig(valid)!
  const expected = { ...staging.wrangler, main: 'index.mjs' }

  async function withManifest(manifest: object, check: (serverDir: string, manifestPath: string) => Promise<void>) {
    const root = await mkdtemp(join(tmpdir(), 'sfb-manifest-'))
    const serverDir = join(root, 'server')
    const manifestPath = join(serverDir, 'wrangler.json')
    try {
      await Promise.all([mkdir(serverDir), mkdir(join(root, 'public'))])
      await writeFile(manifestPath, JSON.stringify(manifest))
      await check(serverDir, manifestPath)
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  }

  it.each(['../public', '..\\public'])('accepts the generated asset directory %s', async (directory) => {
    const assets = { ...expected.assets, directory }
    await withManifest({ ...expected, assets }, async (serverDir, manifestPath) => {
      await assertStagingWorker(staging, serverDir)
      expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toEqual({
        ...expected,
        assets,
        main: 'staging-entry.mjs',
      })
    })
  })

  it.each([
    { directory: '../other' },
    { directory: '..\\private' },
    { directory: '../public/../public' },
    { directory: '/public' },
    { directory: null },
    { html_handling: 'none' },
    { binding: 'OTHER_ASSETS' },
    { run_worker_first: false },
  ])('rejects unexpected asset configuration %o', async (override) => {
    await withManifest({ ...expected, assets: { ...expected.assets, ...override } }, async (serverDir) => {
      await expect(assertStagingWorker(staging, serverDir)).rejects.toThrow('Unexpected staging manifest field: assets')
    })
  })

  it('serves the PWA fallback from assets only on the staging host', async () => {
    await withManifest(expected, async (serverDir) => {
      await writeFile(join(serverDir, 'index.mjs'), 'export default { fetch: () => new Response(null, { status: 404 }) }')
      await assertStagingWorker(staging, serverDir)
      const entry = pathToFileURL(join(serverDir, 'staging-entry.mjs')).href
      const { default: worker } = await import(/* @vite-ignore */ entry)
      const env = { ASSETS: { fetch: () => new Response('offline asset') } }
      const response = await worker.fetch(new Request(`${staging.origin}/offline?__WB_REVISION__=fixture`), env)
      expect(response.status).toBe(200)
      expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
      expect(await response.text()).toBe('offline asset')
      expect((await worker.fetch(new Request('https://www.schachfreunde-biberach.de/offline'), env)).status).toBe(404)
      expect((await worker.fetch(new Request(`${staging.origin}/offline-test`), env)).status).toBe(404)
    })
  })

  it('redirects old archive URLs only on the staging origin and serves the Chronicle assets', async () => {
    await withManifest(expected, async (serverDir) => {
      await writeFile(join(serverDir, 'index.mjs'), 'export default { fetch: () => new Response(\'normal routes\') }')
      await assertStagingWorker(staging, serverDir)
      const entry = pathToFileURL(join(serverDir, 'staging-entry.mjs')).href
      const { default: worker } = await import(/* @vite-ignore */ entry)
      const env = { ASSETS: { fetch: () => new Response('chronicle assets') } }
      const old = await worker.fetch(new Request(`${staging.origin}/blog/archiv/quellen/ausgabe-2013-04-22?year=2013`), env)
      expect(old.status).toBe(308)
      expect(old.headers.get('location')).toBe(`${staging.origin}/chronik/quellen/ausgabe-2013-04-22?year=2013`)
      expect(old.headers.get('x-robots-tag')).toBe('noindex, nofollow')
      expect(await (await worker.fetch(new Request(`${staging.origin}/chronik`), env)).text()).toBe('chronicle assets')
      expect(await (await worker.fetch(new Request(`${staging.origin}/blog/archiviert`), env)).text()).toBe('normal routes')
      expect((await worker.fetch(new Request('https://www.schachfreunde-biberach.de/blog/archiv'), env)).status).toBe(404)
    })
  })

  it('still rejects the production Worker name', async () => {
    await withManifest({ ...expected, name: 'schachfreunde-biberach-de' }, async (serverDir) => {
      await expect(assertStagingWorker(staging, serverDir)).rejects.toThrow('Unexpected staging manifest field: name')
    })
  })
})
