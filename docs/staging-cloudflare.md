# Unlisted Schachfreunde customer staging

Target Worker **schachfreunde-biberach-de-staging** and sole public origin
**https://schachfreunde-biberach-de-staging.sf-hnbiberach.workers.dev**.
No Custom Domain, wildcard route, Version URL, Access application or password.
Anyone with the URL can access it. The Worker returns `noindex, nofollow` on
HTML, assets, APIs and errors, and rejects every other origin before accessing
the application or its data. Search directives do not control access.

The tracked `content` and `public` trees match draft #49 at
`8240acc8ea6209362b2b227788ccb760d967ee30`. The build applies the same
published-only filters to articles, teams and tournaments as draft #49.
Nuxt Content initializes the separate D1 from its packaged snapshot on the
first query. Studio is disabled. The homepage shows the new agenda from the
public Google calendar feed, with an external Google Calendar link as fallback.

## Build from the private source handoff

Extract the handoff ZIP. In a clone containing main `2887d5c` and draft #49
`8240acc8`, run `git bundle verify` on the extracted bundle. Fetch its
`HEAD` into a local staging branch using the commands in the accompanying
README, then switch to that branch. The lockfile and source work on Windows
with Git, Node 24 and the package manager from `package.json`. Use a clean
shell. Never reuse live OG or Studio credentials.

| Build input | Value |
| --- | --- |
| `SFB_BUILD_TARGET` | `staging` |
| `SFB_STAGING_D1_DATABASE_ID` | UUID of `schachfreunde-biberach-de-staging-db` |
| `SFB_STAGING_KV_NAMESPACE_ID` | ID of `schachfreunde-biberach-de-staging-nuliga-cache` |
| `SFB_PRODUCTION_D1_DATABASE_ID` | Independently confirmed live D1 UUID, used only to reject equality |
| `SFB_PRODUCTION_KV_NAMESPACE_ID` | Independently confirmed live KV ID, used only to reject equality |
| `SFB_STAGING_OG_IMAGE_SECRET` | New staging-only base64url key of at least 32 random bytes |

In PowerShell, set process-only inputs with `$env:VARIABLE = 'value'`. Read the
signing key from the staging secret store or generate it securely without
printing it. The OG module embeds its signing key in the **server** bundle.
Keep that output private. The same staging-only value can be set as the dedicated
Worker's runtime `NUXT_OG_IMAGE_SECRET` if needed. Never put it in Git, Wrangler
`vars`, terminal arguments, screenshots or the private source handoff.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec vitest run tests/staging-build.test.ts
node scripts/check-staging.mjs
pnpm exec wrangler deploy --config .output/server/wrangler.json --dry-run
```

Use synthetic IDs and a disposable key for local tests. The smoke test uses
Miniflare D1 and KV and local league fixtures, with Google requests stubbed.
Install the Playwright browser or set `SFB_TEST_CHROMIUM` to Chromium.
Do not upload the synthetic build.

## First upload from an approved Cloudflare session

1. Independently confirm Wrangler authentication, the Cloudflare account and
   its `sf-hnbiberach.workers.dev` subdomain. Verify both staging resource names
   and IDs in that account and confirm the live IDs used for the denylist.
   If the target Worker already exists, verify it is the dedicated staging
   Worker and has no other routes or Custom Domains before continuing.
2. Rebuild using the verified staging IDs and staging key. In the exact generated
   `.output/server/wrangler.json`, check the dedicated Worker name,
   `main: staging-entry.mjs`, `workers_dev: true`,
   `preview_urls: false`, `assets.run_worker_first: true`, and only DB,
   NULIGA_CACHE and ASSETS. No routes, service bindings or plaintext vars.
   Confirm the dry run. Use the pinned Wrangler and the same explicit config
   for the approved upload by removing `--dry-run` from the command above.
3. Confirm the dashboard shows the stable Worker URL as the only public URL
   and Version URLs disabled. Check signed out that the root, a direct article,
   a static asset and an API respond with `X-Robots-Tag: noindex, nofollow`.
   Test `/#training` with the real calendar, Club Pulse and one team detail
   with live league data, Blog and Kontakt. Verify cold D1 initialization,
   warm KV behavior, staging-signed OG, and that Studio stays unavailable.
   Confirm prior Version URLs do not serve this build. If the hostname or
   bindings differ from the approved ones, stop and inspect the dedicated
   Worker's settings before sharing the URL.

Cloudflare account permissions needed are Worker deployment plus read
verification of the relevant D1/KV resources and account, with secret write
access only for the dedicated Worker if setting a runtime signing key.
Check Free-plan CPU and subrequest limits in the first hosted smoke.

## Workers Builds

Workers Builds supports per-Worker Git settings. A future dedicated Git project
could point only the staging Worker at a dedicated branch, with preview builds
disabled and an explicit staging deploy command. The current staging guard
intentionally rejects Workers Builds CI markers, so a native Builds setup
would need a separately tested, explicitly allowlisted staging-CI path. A push
to the current repository could trigger the existing preview. The immediate
path is the manual upload of the exact local build from an already approved
operator session.

[Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
· [Worker URL controls](https://developers.cloudflare.com/workers/previews/custom-domains/)

## Public calendar freshness

The same-origin calendar POST and the training projection share one parsed
Google ICS snapshot, stored as `home-calendar:v1` under the environment's
existing Nitro cache mount (`NULIGA_CACHE`). Responses stay `no-store`.
A successful read remains fresh for 15 minutes. For the rest of the first
24 hours the agenda can show the last successful snapshot with its timestamp
in the footer while the Worker refreshes it via waitUntil. A single cache-only
recheck per stale response joins the refresh or reads its result from KV.
The training card shows general hours until a fresh event is available.
After 24 hours the request needs a successful fetch or shows an error with
the Google Calendar link. A valid empty calendar replaces earlier data.

Refreshes run on demand, coalesced per isolate. On failure a separate
five-minute retry marker preserves the last good value. KV replication
is eventual, so simultaneous cold Workers may still fetch independently.
There is no scheduled polling or distributed lock.
