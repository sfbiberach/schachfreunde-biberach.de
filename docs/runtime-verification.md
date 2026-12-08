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
