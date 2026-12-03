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
