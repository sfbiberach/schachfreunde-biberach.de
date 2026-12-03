# Schachfreunde runtime verification

The fast per-PR gate is `pnpm verify`: lint, content structure and media checks, types, and unit tests. Keep nuLiga HTML/cache tests fixture-backed and avoid contacting the league in the CI gate.

For deployment-sensitive changes, build the Cloudflare Worker with the documented public site URL, run the generated Worker with local Wrangler (not `--remote`), then run `node scripts/check-worker-runtime.mjs http://127.0.0.1:39143`. Use a fresh local D1/KV state first, then repeat against warm state. Run `node scripts/validate-generated-output.mjs` as part of the production-build gate. The runtime script is localhost-only and never opens OAuth, writes content, or calls the league directly. It does not prove Studio publish/authentication, production binding credentials, preview indexing, locale parity, or edge CPU.

For browser behavior, keep one representative article and contact route as stable fixtures: Chromium desktop and 390 px mobile, check client navigation, native keyboard anchors, article heading/TOC and clipboard behavior, no hydration errors, and no horizontal overflow. Keep screenshots as opt-in review artifacts from a real local Worker or exact preview, not visual snapshot gates across machines.

Run a separate scheduled/manual browser smoke for the real preview or live site, only with read-safe checks: public RSS/sitemap/canonical, training content, no 500s, and report external nuLiga data separately from the site's fixture tests. No production Studio writes or OAuth in CI.


## Nitro 3 experiment baseline (2026-12-03)

On exact dependency draft #40 (`4adaf32`) plus the one Nitro 3 RC package, Nuxt 4.7.1 selected Nitro 3.0.261103-rc and produced a Cloudflare Worker. Both workers were built with the configured canonical site URL and previewed through local Wrangler with isolated D1/KV and a generated non-production session setting. No OAuth, remote D1, or deploy was used.

- Nitro 2.14.0: all 9 URL checks pass (once the Worker is ready).
- Nitro 3 RC: 8/9 pass. A missing team returns 500 instead of 404: public SQL assets are served, but the nested Nuxt Content lookup returns 404 for the same dump, so the fresh D1 table is not initialized. Inspect propagation of the Cloudflare ASSETS binding through Nuxt's in-process server fetch before considering an upgrade. Existing prerendered pages alone cannot detect this.
- Both generated output validators pass. The Nitro 3 build emits a separate link-checker error (`headers.raw` is missing) and module compatibility warnings. Keep this branch explicitly out of production until dynamic content and SEO validation both pass.
- Anonymous Studio session behaves on both versions with the synthetic setting. The editor's real GitHub auth/write flow remains untested.

