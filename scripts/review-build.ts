import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const branch = process.env.WORKERS_CI_BRANCH
if (process.env.WORKERS_CI === '1' && !branch) {
  throw new Error('Cloudflare builds must identify their Git branch')
}

export const isolatedReview = branch === 'codex/schach-ui-integration'
export const reviewWorkerName = 'schachfreunde-biberach-de'

export function reviewContentSource(directory: string, prefix?: string) {
  const include = `${directory}/**/*.{md,yaml}`
  if (!isolatedReview && process.env.SFB_BUILD_TARGET !== 'staging') {
    return prefix ? { include, prefix } : include
  }
  const root = fileURLToPath(new URL(`../content/${directory}/`, import.meta.url))
  const exclude = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(file => file.isFile() && ['.md', '.yaml'].includes(extname(file.name)))
    .flatMap((file) => {
      const path = join(file.parentPath, file.name)
      const source = readFileSync(path, 'utf8')
      const frontmatter = file.name.endsWith('.md')
        ? source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
        : source
      return frontmatter && parse(frontmatter)?.published === true ? [] : [`${directory}/${path.slice(root.length)}`]
    })
  return prefix ? { include, exclude, prefix } : { include, exclude }
}

export async function assertReviewWorker(serverDir: string) {
  const config = JSON.parse(await readFile(join(serverDir, 'wrangler.json'), 'utf8'))
  assert.equal(config.name, reviewWorkerName)
  assert.equal(config.main, 'index.mjs')
  assert.deepEqual(config.assets, { binding: 'ASSETS', directory: '../public' })
  for (const key of Object.keys(config)) {
    assert(['name', 'main', 'assets', 'compatibility_date', 'compatibility_flags', 'no_bundle', 'rules'].includes(key), `Unexpected setting in the isolated review upload: ${key}`)
  }

  const forbidden = /NULIGA_CACHE|Invalid binding `DB`|cloudflare-d1|__nuxt_studio\/auth|STUDIO_GITHUB_CLIENT_(?:ID|SECRET)|NUXT_OG_IMAGE_SECRET/
  let disabledDatabaseAdapter = false
  for (const file of await readdir(serverDir, { recursive: true })) {
    if (!/\.(?:mjs|js)$/.test(file)) {
      continue
    }
    const code = await readFile(join(serverDir, file), 'utf8')
    assert(!forbidden.test(code), `Persistent storage or publishing code in isolated review module: ${file}`)
    disabledDatabaseAdapter ||= code.includes('Review content is available as prerendered pages only')
  }
  assert(disabledDatabaseAdapter, 'The isolated Worker is missing its disabled Content database adapter')
}
