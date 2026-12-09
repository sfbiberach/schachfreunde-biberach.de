import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import process from 'node:process'

const { WORKERS_CI: workersCi, WORKERS_CI_BRANCH: branch } = process.env
assert(workersCi === '1' && branch === 'staging/archive', 'Not the dedicated Cloudflare staging branch')
const env = {
  ...process.env,
  SFB_BUILD_TARGET: 'staging',
  SFB_STAGING_OG_IMAGE_SECRET: randomBytes(48).toString('base64url'),
  WRANGLER_SEND_METRICS: 'false',
}
for (const name of ['SFB_STAGING_D1_DATABASE_ID', 'SFB_STAGING_KV_NAMESPACE_ID', 'SFB_PRODUCTION_D1_DATABASE_ID', 'SFB_PRODUCTION_KV_NAMESPACE_ID']) {
  assert(env[name], `Missing configured staging build variable: ${name}`)
}
const manifest = '.output/server/wrangler.json'

function run(...args) {
  const result = spawnSync('pnpm', args, { env, stdio: 'inherit' })
  if (result.error) {
    throw result.error
  }
  assert(result.status === 0, `Staging command failed: pnpm ${args[0]}`)
}

if (process.argv[2] === 'build') {
  run('build')
  run('exec', 'node', 'scripts/validate-generated-output.mjs')
  run('exec', 'wrangler', 'deploy', '--config', manifest, '--dry-run')
}
else {
  assert(process.argv[2] === 'deploy', 'Specify build or deploy')
  const config = JSON.parse(readFileSync(manifest, 'utf8'))
  assert(config.name === 'schachfreunde-biberach-de-staging' && config.main === 'staging-entry.mjs')
  assert(config.workers_dev && !config.preview_urls && config.assets.run_worker_first)
  assert(!config.routes && !config.services && !config.vars)
  assert(config.d1_databases.length === 1 && config.d1_databases[0].database_id === env.SFB_STAGING_D1_DATABASE_ID)
  assert(config.kv_namespaces.length === 1 && config.kv_namespaces[0].id === env.SFB_STAGING_KV_NAMESPACE_ID)
  assert(env.SFB_STAGING_D1_DATABASE_ID !== env.SFB_PRODUCTION_D1_DATABASE_ID)
  assert(env.SFB_STAGING_KV_NAMESPACE_ID !== env.SFB_PRODUCTION_KV_NAMESPACE_ID)
  run('exec', 'wrangler', 'deploy', '--config', manifest)
}
