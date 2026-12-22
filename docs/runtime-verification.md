# Schachfreunde runtime verification

The fast per-PR gate is `pnpm verify`: lint, content structure and media checks, types, and unit tests. Keep nuLiga HTML/cache tests fixture-backed and avoid contacting the league in the CI gate.

For deployment-sensitive changes, build the Cloudflare Worker with the documented public site URL, run the generated Worker with local Wrangler (not `--remote`), then run `node scripts/check-worker-runtime.mjs http://127.0.0.1:39143`. Use a fresh local D1/KV state first, then repeat against warm state. Run `node scripts/validate-generated-output.mjs` as part of the production-build gate. The runtime script is localhost-only and never opens OAuth, writes content, or calls the league directly. It does not prove Studio publish/authentication, production binding credentials, preview indexing, locale parity, or edge CPU.

For browser behavior, keep one representative article and contact route as stable fixtures: Chromium desktop and 390 px mobile, check client navigation, native keyboard anchors, article heading/TOC and clipboard behavior, no hydration errors, and no horizontal overflow. Keep screenshots as opt-in review artifacts from a real local Worker or exact preview, not visual snapshot gates across machines.

Run a separate scheduled/manual browser smoke for the real preview or live site, only with read-safe checks: public RSS/sitemap/canonical, training content, no 500s, and report external nuLiga data separately from the site's fixture tests. No production Studio writes or OAuth in CI.


## Nitro 3 experiment baseline (2026-12-03)

On exact dependency draft #40 (`4adaf32`) plus the one Nitro 3 RC package, Nuxt 4.7.1 selected Nitro 3.0.261103-rc and produced a Cloudflare Worker. Both workers were built with the configured canonical site URL and previewed through local Wrangler with isolated D1/KV and a generated non-production session setting. No OAuth, remote D1, or deploy was used.

- Nitro 2.14.0: all 9 URL checks pass (once the Worker is ready).
- Nitro 3 RC: 8/9 pass. A missing team returns 500 instead of 404: public SQL assets are served, but the nested Nuxt Content lookup returns 404 for the same dump, so the fresh D1 table is not initialized. Inspect propagation of the Cloudflare ASSETS binding through Nuxt's in-process server fetch before considering an upgrade. Existing prerendered pages alone cannot detect this.
- Both generated output validators pass. The Nitro 3 build emits a separate link-checker error (`globalThis.$fetch` is missing in its `.raw` call) and module compatibility warnings. Keep this branch explicitly out of production until dynamic content and SEO validation both pass.
- Anonymous Studio session behaves on both versions with the synthetic setting. The editor's real GitHub auth/write flow remains untested.


### Cloudflare D1 compatibility follow-up

The portable Content cloudflare handler falls back to in-process serverFetch
when the nested event lacks an ASSETS binding. An external request can see
the existing SQL asset, but the nested fetch bypasses the Worker asset
interceptor and returns 404. Content then queries a D1 table it never
initialized. The experimental pnpm patch asks Cloudflare for its documented
runtime env binding only when the existing request-scoped checks have failed.
It does not add a route, query remote D1, or broaden SQL asset exposure. Keep
the patch only while a supported upstream upgrade does not cover this case.

Use the built Worker with fresh local D1/KV persistence, then repeat against
the same process. Supply a synthetic NUXT_STUDIO_AUTH_SESSION_SECRET only for
local Wrangler; do not use or log the production secret. The anonymous
session check is not Studio sign-in or publishing verification.

A separate prerelease issue is not repaired: nuxt-link-checker 5.3.0 calls
globalThis.$fetch.raw during prerender when $fetch is undefined. Preserve
link checking; do not redirect this to the production site or suppress the
error as a workaround. Worker scope is experimental pending upstream fixes,
current-main reproducibility and hosted preview verification.

In one historical matched local run, Nuxt's configured Cloudflare builds
took 116 s and 87 s for Nitro 2 and 3. The Nitro bundle phase was 55.6 s
(Rollup) and 18.1 s (Rolldown). Those timings are neither Cloudflare deploy
durations nor visitor TTFB. Compare uploads with Wrangler's dry-run; the
current Workers bundle limit is 64 MiB uncompressed on Free and Paid, and
gzip figures are diagnostic only. Public assets and sourcemaps are not
equivalent to executable upload bytes.

## Current-main rerun (2026-12-08)

Baseline `469b58b1f1af0df3e1fccd77c22a0759e330b251` is the observed remote
`main`. The review applies only `a25e4ea917e714aef92c30e223f5fb570b8e604c`
to that base. It excludes the downstream SEO 6, OG Image 7 and archive
redirect commits. Nitro `3.0.261103-rc` was still the npm latest tag and matches
the peer range of Nuxt's v3 adapter. Selecting that dependency is Nuxt 4.7.1's
documented opt-in. Keep the default Nitro v2 compatibility layer for modules in
this review.

| Layer | Baseline | Review |
| --- | --- | --- |
| Nuxt and selected server adapter | Nuxt 4.7.1, `@nuxt/nitro-server` 4.7.1 | Nuxt 4.7.1, `@nuxt/nitro-v3-server` 4.7.1 |
| Runtime | `nitropack` 2.14.0, H3 1.15.11 | Nitro 3.0.261103-rc, H3 2.0.8, srvx 1.0.8 |
| Content and editor | Content 3.17.0, Studio 1.8.2 | Same, with a Content patch for nested Cloudflare D1 initialization |
| SEO and images | SEO 5.3.16, Link Checker 5.3.0, OG Image 6.10.4, Takumi 2.22.1 | Same |
| Worker and build tools | Wrangler 4.170.0, local Node 24.22.3 | Same, with the v3 builder's Rolldown |
| CI runtime | Workflow Node 22 | Same. Use a patch at or above 22.22.3, the stricter Nuxt 4.7.1 floor |

The candidate still resolves `nitropack` and H3 v1 through legacy consumers.
The runtime uses H3 v2 alongside a targeted Nuxt compatibility layer for
Scripts, Icon, SEO, Site Config, MDC and Studio. The D1 patch uses the Worker's
ASSETS binding when the nested event has none. The RSS handler uses the public
Content server import, and the cached league lookup uses Nuxt's portable
request-event type. The `cache` mount is preserved with the existing
`NULIGA_CACHE` binding. Keep `unstorage` for this mount and old consumers.
Review the unused direct H3 v1 declaration and explicit declaration of the
transitively resolved RSS `ufo` import separately. None of the upstream SEO,
OG, or editor upgrades is included. Link Checker 6 needs Site Config 5 and
ships with SEO 6, so it is not an isolated drop-in in this graph.

### Evidence from both frozen lockfiles

The unmodified production command stopped on both branches at Google's font
metadata request because the workspace proxy returned HTTP 403. In a
second matched local run, the Nuxt Fonts provider used the same local Inter
and Lora WOFF2 files by filename on both sides. OG remained enabled. The
clean source and lockfiles were unchanged by this fixture. Both Cloudflare
outputs passed the generated-output validator. Dry-run upload sizes were
**8,942.78/2,944.72 KiB** and **7,927.74/2,872.83 KiB** respectively
(raw/gzip), about 11.35% and 2.44% smaller for the review. The candidate's
effective config explicitly enables Nitro minification. These are bundled
Worker sizes for the matched build, not hosted latency or startup CPU.

Fresh local Miniflare instances used synthetic D1 and KV identities,
nonproduction test settings, and outbound handlers that returned fixtures or
a 503. The Worker config retained ASSETS, DB and NULIGA_CACHE without
publishing or using any account bindings. Both Workers returned the same
statuses for the sampled home, contact, blog/article, teams/team detail,
tournaments/detail and legal routes, a canonical 307 trailing-slash redirect,
a genuine 404 for missing content and an anonymous Studio session. The sitemap
and RSS had matching canonical URL sets (81 sitemap URLs and 36 RSS items).
Robots, navigation/search JSON, a generated CSS asset and current sample OG
images returned 200. Main has a Google Calendar iframe and no separate
`/api/calendar-preview` endpoint in both Workers.

For the known team, a synthetic upstream failure gave 500 in both existing API
handlers, while the team SSR page still returned 200 and Club Pulse reported
zero of six teams. A healthy league fixture gave 200 on cold and warm requests
in both Workers, with two outbound reads on the first call, none on the second
and a written KV entry. A missing team returned 404 with both empty and warm
local D1. This is evidence for the D1 workaround in this probe, not a verification
of hosted IDs, credentials, or a real Studio publish run.

All 48 archived static OG paths exist in both outputs and match each other
byte-for-byte in the paired runs. Their bytes differ from the historical
manifest with the original fonts. Six archived signed team URLs returned 403
under synthetic settings in both Workers. Current generated team OG worked in
both. Published signature continuity is therefore still open, without a
demonstrated Nitro-only regression in that test.

### Release decision

Keep Nitro 2 on production. Link Checker 5.3.0 still reports
`globalThis.$fetch.raw` errors in the v3 prerender hook even though the Worker
build exits successfully. Keep link checking active. Transfer this to a
separate compatibility review with an intentional broken-link fixture. Keep
SEO/OG URL and signature changes separate, including the prior experimental
redirects. Securely verify the published signed paths on a genuinely isolated
Cloudflare preview before planning a rollout. The generated configuration has
no separate Preview resource declarations, so a version URL alone does not
establish D1/KV isolation. No hosted TTFB, startup CPU or production binding
parity was measured.

Rollback is the baseline commit and its frozen lockfile. Revert the Nitro
opt-in and its companion Content/type changes together. This review makes no
remote DB migration or routing change. If deployed later, keep the preceding
known-good Worker version available for the owner to restore.

References: [Nuxt 4 Nitro opt-in](https://nuxt.com/docs/4.x/getting-started/upgrade#testing-nitro-v3),
[Nitro migration](https://nitro.build/docs/migration),
[Nitro release candidate](https://nitro.build/blog/v3-rc),
[Workers size limits](https://developers.cloudflare.com/workers/platform/limits/#worker-size),
[Workers Preview resource isolation](https://developers.cloudflare.com/workers/previews/resources/),
[Nuxt SEO release notes](https://nuxtseo.com/releases).

## Link Checker and published team OG follow-up (2026-12-08)

The preceding audit at `f77c385c921d379160a023f7b118c35f247b2284` is the
checkpoint. This review remains based on remote main
`469b58b1f1af0df3e1fccd77c22a0759e330b251`. This update changes neither the UI
draft nor the published Worker.

### Link Checker

Link Checker 5.3.0's `dist/runtime/shared/crawl.js` calls
`globalThis.$fetch.raw` for internal targets that are absent from the
prerender and public-file maps. The build's six team details are intentionally
rendered dynamically. On Nitro v2 the prerender entry initialized the global
in the same Node process. Nitro 3.0.261103-rc renders through an isolated
`env-runner` Node Worker, while the checker runs in the build coordinator
after the Worker has closed. Nuxt's transitional event plugin only initializes
the global inside the Worker. This is a build-process/lifecycle mismatch
rather than a missing polyfill on the deployed Worker.

Two pinned patches pass the prerender Worker's request function explicitly to
`prerender:done` until that hook finishes. The Worker closes in `finally`,
and the checker uses that transport only for local checks during the build.
Absolute remote checks still follow the checker setting. No local link check
falls back to requesting the live site. The patches also read Nitro 3's
`error.status` for failed prerender targets. This is a project-level
compatibility bridge around the installed RC and current checker. The additive
hook field is local to this patch, not a published Nitro API.

The Cloudflare preset build with the same font fixture completed without the
previous six exceptions. The generated output validator passed. A second build
enabled the checker reports and `failOnError`, used fixture nuLiga HTML and
added a temporary page linking to a real dynamic team and a missing route.
The missing route was excluded from Nitro's own prerender queue so this tested
the checker itself. The checker recorded all six actual team routes as 200,
the missing route as 404, emitted exactly one link error and exited 1. The
temporary page and output are outside this candidate. A full generated Worker
test also returned 200 for the real home, article, team, tournament and legal
entry points, plus RSS and sitemap. The same degraded league response as the
checkpoint was observed under the outage fixture.

### Six exact historic signed team image URLs

The public signed team URLs and PNG bodies already archived in the separate
historical review at `5c17a7dcc8695345d6cc6e5ae93b7d09432e68d1` are recorded in
[the manifest](legacy-team-og-assets.json). Only these six image assets and
their exact GET/HEAD redirects are brought forward. The migration does not
upgrade SEO or OG Image. The redirects run before the signing middleware
and resolve to same-origin static PNGs. Queries, altered signatures, other
paths and other methods fall through to the existing route rules.

`node scripts/check-legacy-team-og.mjs` ran against the generated Cloudflare
Worker in local Miniflare. For all six exact historical URLs, both GET and HEAD
returned 302 to the manifest's archive, and the PNG's length and SHA-256
matched. These requests used no signing key. A separate fresh isolate injected
a randomly generated, disposable test key and verified the actual signed link
emitted by the team HTML with the pinned OG 6.10.4 signature implementation.
That link rendered a PNG, and missing and altered signatures returned 403.
The exact archives did not match modified requests. A public GET to each
historical URL was blocked by HTTP 403 at the workspace CONNECT proxy before
reaching production. No production key was read or moved. These results
establish local archive and current signing behavior from the archived
snapshot. The hosted archive bytes, cached responses, runtime signing key
continuity and all other historic runtime URLs remain outside this proof.

### Additional dependency and release decisions

| Component | Resolved in the candidate | Decision |
| --- | --- | --- |
| Nuxt and Nitro adapters | Nuxt and v3 adapter 4.7.1, Nitro 3.0.261103-rc, transitive nitropack 2.14.0 | Keep the opt-in pinned. Keep legacy consumers on their existing graph. |
| Server and renderer transport | H3 2.0.8 and 1.15.11, srvx 1.0.8, env-runner 0.3.11, ofetch 1.5.1 and 2.0.0-alpha.3 | Use the portable Nuxt request surface and the local build-only checker bridge. Keep both transport generations until legacy modules migrate. |
| Content, cache and editor | Content 3.17.0, db0 0.3.4 and 0.4.2, unstorage 1.17.6 and 2.0.0-beta.0, Studio 1.8.2 | Keep the Content patch and existing mounts for this review. Defer the deprecated storage/devStorage-to-kv rewrite until separately tested. Verify Studio publish in isolation before release. |
| SEO and media | SEO 5.3.16, Site Config 4.2.3, Link Checker 5.3.0, OG Image 6.10.4, Takumi core/WASM 2.22.1 | Keep versions. Keep the six archive redirects separate. SEO 6, Site Config 5, Link Checker 6 and OG Image 7 are another migration, including its distinct signing and URL model. |
| Layer and remaining legacy consumers | Happy Designs UI 0.20.2, Scripts 1.3.15, Icon 2.6.4, MDC 0.23.4, Fonts 1.2.2, Rolldown 1.3.4 | Keep versions. Recheck the runtime compatibility warnings after upstream portable entry points ship. Defer unused H3 declaration and transitive ufo 1.6.4 cleanup. |
| Build and Worker simulation | Wrangler 4.170.0, Miniflare 5.20261129.0-beta, workerd 1.20261129.1, local Node 24.22.3, CI Node 22 | Keep deployment settings and tool versions. Confirm CI's Node patch meets Nuxt's 22.22.3 floor and validate the actual Worker in isolation. |

Full `pnpm verify` passed lint, content validation, typecheck and 43 tests.
The follow-up used pnpm 11.25.0 in this workspace, while the repository still
declares pnpm 11.11.0.

Patch-qualified peer snapshots changed in the lockfile without changing package
version identities in its package table. The final archived PNG files add
368,587 bytes of static assets. The Worker sizes above were taken at the
previous checkpoint and should be rerun before applying a release size budget.

Keep production on Nitro 2 until a supported Nitro release and upstream or
maintained replacements for the compatibility patches are available. Verify a
Cloudflare preview with genuinely separate DB/KV and a disposable signing setup,
numbers for cold/warm behavior in that environment, Studio auth/publish, and
the known archive URLs against that artifact and the live public baseline.
The default generated config contains no separate Preview resource declarations.
A version URL alone does not establish isolation. No hosted preview was
created. Revert the local changes back to the main baseline as a unit to
restore the frozen Nitro 2 graph. If a future version is deployed, retain and
restore the preceding known-good Worker and its bindings.

Official references: [Nitro 3 migration](https://nitro.build/docs/migration),
[Nuxt 4 Nitro v3 opt-in](https://nuxt.com/docs/4.x/getting-started/upgrade#testing-nitro-v3),
[Link Checker build validation](https://nuxtseo.com/docs/link-checker/getting-started/installation),
[OG Image signing migration](https://nuxtseo.com/docs/og-image/migration-guide/v7),
[Cloudflare resource isolation](https://developers.cloudflare.com/workers/previews/resources/).

## Draft #49 integration check

The first parent of this integration is the scoped mobile accordion change
`f8531cc1148b891480bd0b4d0ba917e94e7da2e7` on top of the hosted draft
`72531ea12be5d408492d91914273429eafa6ea5c`. The second parent is the audited
Nitro candidate `798f0ad8cdda6251bab96917d6dbf6f50b6a500d`. The integration
keeps the draft's team manifest, calendar, selected prerender routes and CSS.
The calendar now uses Nuxt's portable handler and the actual Worker request
URL and lifetime hook. The navigation endpoint reuses the existing cache
policy with the portable response headers.

The frozen install and `pnpm verify` passed with 104 tests. The standard
production build could not obtain Google font metadata through this
workspace's proxy. The same Cloudflare preset built locally using a known
Lora WOFF2 and public league fixtures. The generated-output validator passed.
Compiled local Workers used synthetic D1 and KV. For direct navigation the
homepage, contact, blog, sampled article, team, tournament, and legal
routes, RSS, sitemap, navigation and search returned 200. A missing team and
article returned 404 and the contact trailing slash redirected. The
fixture-backed league API returned 200 cold and warm for the first team,
with two cold upstream reads and none on the warm call. The outage returned
the same team API 500 and Club Pulse 503 as the prior local draft, with the
team page still returning 200.

On the named origin in local Workerd, two simultaneous calendar requests
made a single isolated upstream fixture request. Success reused memory and
failure returned 502 followed by a cooldown 429. The production, alternate
Workers URL, wrong origin, cross-site and forwarded-host tests made no
calendar request. Chromium at 390 and 1440 opened the actual home
`/#training` entry against the generated Worker and verified agenda event
and dialog, error fallback, Blog navigation, CSS/JS, and the mobile contact
accordion. All six exact legacy OG links returned the archived PNGs by
hash. The current team page now emits a static OG path. The test checks that
PNG and uses the module's encoder with a disposable key to exercise the
dynamic signing path and wrong/missing signatures independently.

The anonymous Studio session responded with a disposable local session
secret, without OAuth or a publication attempt. Without any session secret,
that endpoint itself returns the pinned Studio module's `Empty password`
500, while the public site still works. Existing configuration targets
`main` for Studio publication. Hosted review must use isolated nonproduction
credentials or omit Studio access. No real write was attempted.

GitHub records Workers Builds build
`b2609657-dd63-4246-8f3d-cd977c7e3901` and its exact previous review version
`c9d399a5-0ee4-4f82-818d-da2ae4d2c7bd`. That check does not list the actual
preview command, DB/KV resource IDs or Studio credential scope. Both
project and generated Wrangler configuration use bare DB and NULIGA_CACHE
bindings without an isolated preview declaration. No authenticated Cloudflare
read-only inventory was available. Do not trigger the existing build until
the effective bindings and Studio configuration are verified against the
production resources. The existing alias and prior rollback version remain
available. No Cloudflare or GitHub state was changed.

### Data-isolated branch build

Cloudflare Workers Builds provides the Git branch in `WORKERS_CI_BRANCH`.
The isolated build is selected only for `codex/schach-ui-integration`.
Workers Builds without a branch and an isolated build with a non-Worker
preset fail before upload. The final compiler hook checks the generated
Wrangler manifest and bundled server modules for the expected isolated
capabilities. The review is labeled in the page shell. The normal configuration
is retained on main and other branches.

Nuxt Content still uses local SQLite when prerendering. In the compiled
review Worker the Content database adapter always rejects runtime queries.
The published prerendered HTML, Nuxt payload and SQL dump assets remain
available. The review excludes unpublished articles, teams and tournaments
from the Content source, including the public browser SQL dumps. Browsers
without WebAssembly cannot use the runtime database fallback in this mode.
NuLiga uses its existing public team lookups with per-isolate memory only.
Club Pulse cannot look up its published team list dynamically in this mode and
uses the existing unavailable state. The agenda uses the existing public
feed and in-memory cooldown. The Studio module is disabled, and the review
build omits Studio's build-time credential replacements. OG stays available
from prerendered images and exact legacy redirects, with runtime image creation
and signing disabled in the review build.

`node scripts/check-isolated-review.mjs` checks the compiled Worker twice,
including with synthetic D1/KV and synthetic Studio/OG values injected into a
fresh Workerd instance. That run verifies static public routes, a published-only
article dump, a deliberate runtime-query 503, the league's memory reuse,
the named-host calendar, unauthorized-host 404, Studio 404s, and the six
legacy OG image hashes. D1 and KV persist only their original test canaries.
No production secret or real storage resource is used by the test.
Chromium also checked agenda success and fallback, Blog filter, article and
team entry, and the mobile contact accordion with the generated assets.

The existing branch job's operator-confirmed commands are `pnpm run build`
and `npx wrangler versions upload`. This is the old Version URL/alias path.
Wrangler 4.170.0 derives the normal alias from the Cloudflare branch name.
Its dry run for the same alias accepted the package and listed only ASSETS
(2,972.25 KiB raw, 789.42 KiB gzip). Legacy version uploads may retain
server-side secret bindings. Runtime safety here comes from removing access
paths and from the injected-binding checks, not from an assumption that
version upload clears inherited bindings. No upload was used to test the
binding-free manifest.

## Release #59 · December 2026

Nuxt stays on 4.7.1. Use the committed lockfile with pnpm 11.11.0. The migration
pairs [Nuxt SEO 6](https://nuxtseo.com/docs/nuxt-seo/releases/v6) with
[OG Image 7](https://nuxtseo.com/docs/og-image/releases/v7). It also includes
[Nuxt UI 4.13.3](https://github.com/nuxt/ui/releases/tag/v4.13.3), Vue 3.5.48,
VueUse 15, Nitro 3.0.261211-rc, PWA 2 and Vitest 5. The Nitro KV configuration
still uses the existing NULIGA_CACHE binding. The obsolete Nitro and link
checker patches and Workbox overrides have been removed. Content 3.17.0 and
Studio 1.8.2 still need their existing patches. Keep better-sqlite3 on the
12.x dependency line shared with @happydesigns/ui 0.20.2. Installing v13
alongside it resolved two separate Content instances with incompatible types.

### Worker verification

- Run the production build locally with isolated D1 and KV IDs. Use the
  existing signing secret in the hosting environment only. OG Image 7
  prefers NUXT_APP_SECRET and accepts the deprecated NUXT_OG_IMAGE_SECRET
  fallback. Verify the active binding is at least 32 characters before
  release. Keep signing enabled and avoid a simultaneous key rotation.
- Run `node scripts/check-legacy-team-og.mjs`. It checks 60 previous static
  assets by digest, six exact team redirects and a signed dynamic image with
  a disposable local secret. The negative tests exercise a worker without a
  secret and requests with absent or invalid signatures.
- The build validator checks static references for both aspect ratios.
  Run the localhost Worker check above to fetch actual PNGs and verify
  their dimensions. A prerendered page needs two independent OG image keys
  because v7 retains only the final image for each key.
- In a fresh local browser, fail the positions endpoint, retry, then serve a
  partial response with only team two missing. Verify its missing-data text,
  no download without fixtures, and a normal list when selecting team one.
  Also try stale results, a valid empty list, a missing archive, calendar
  failure, team detail failure and an unknown team path. During a retry only
  data for the same team and season may remain visible. Provider cooldowns
  are shared across visitors. Retrying the API does not force a nuLiga crawl.

### Remaining dependency risk

The December 22 lockfile audit reports 34 advisories (27 high, 6 moderate,
1 low, 0 critical). Re-run `pnpm audit` when reviewing. The tar 7 dependency
is used by node-pre-gyp through NFT. The patched major is outside the parent
range. The remaining minimatch and KaTeX paths involve packaging and lint.
NuLiga reads use cheerio/slim and htmlparser2. The regular Cheerio entry with
parse5 is used by local checks. Content still depends on Zod 3 and its
development socket client pins ws 8.21.x. Runtime league and calendar schemas
use the direct Zod 4 dependency. Studio brings IPX, sharp and CSS selector
dependencies. The Worker stubs native sharp. Reassess before enabling native
image processing or accepting untrusted uploads. Revisit those dependencies
through compatible upstream updates.
