# Schachfreunde runtime verification

The fast per-PR gate is `pnpm verify`: lint, content structure and media checks, types, and unit tests. Keep nuLiga HTML/cache tests fixture-backed and avoid contacting the league in the CI gate.

For deployment-sensitive changes, build the Cloudflare Worker with the documented public site URL, run the generated Worker with local Wrangler (not `--remote`), then run `node scripts/check-worker-runtime.mjs http://127.0.0.1:39143`. Use a fresh local D1/KV state first, then repeat against warm state. Run `node scripts/validate-generated-output.mjs` as part of the production-build gate. The runtime script is localhost-only and never opens OAuth, writes content, or calls the league directly. It does not prove Studio publish/authentication, production binding credentials, preview indexing, locale parity, or edge CPU.

For browser behavior, keep one representative article and contact route as stable fixtures: Chromium desktop and 390 px mobile, check client navigation, native keyboard anchors, article heading/TOC and clipboard behavior, no hydration errors, and no horizontal overflow. Keep screenshots as opt-in review artifacts from a real local Worker or exact preview, not visual snapshot gates across machines.

Run a separate scheduled/manual browser smoke for the real preview or live site, only with read-safe checks: public RSS/sitemap/canonical, training content, no 500s, and report external nuLiga data separately from the site's fixture tests. No production Studio writes or OAuth in CI.


## Nitro 3 preview candidate

The production baseline is Nitro 2.14.0 on `469b58b1`. Nuxt 4.7.1 selects pinned Nitro `3.0.261103-rc` when it is present in this project. This is a release candidate, not stable Nitro 3. Use Node 22.22 or later, pnpm 11.11.0, and a frozen install; see the [Nitro migration guide](https://nitro.build/docs/migration). This branch changes neither the deployed site nor its Cloudflare bindings.

The Nuxt Content 3.17.0 patch addresses a local, repeatable cold-D1 failure. Nested Content requests can lose the request-scoped ASSETS binding, causing a 404 for an existing SQL asset, and later a missing SQLite table. Only after the usual binding lookups fail, the patch retrieves ASSETS through Cloudflare's documented `cloudflare:workers` module. This is not a new route and does not change exposure. Remove the patch after a matching upstream fix has passed fresh and warm verification.

Nuxt's temporary Nitro 2 compatibility layer still covers older module imports; watch Studio, Nuxt Scripts, Icon and MDC when upgrading. `storage`/`devStorage` are currently accepted but deprecated in Nitro 3; migrate their cache driver separately with fixture and persistence parity. Link Checker comes from Nuxt SEO 6, keeps internal links checked, and removes the v5 prerender `$fetch.raw` failure; external checks are disabled in this build. See [SEO compatibility notes](seo-migration.md) for old image URLs.

Only run fixture-backed team/D1/KV/Studio checks in isolated Miniflare or a preview with explicitly isolated resources and synthetic binding configuration. A Cloudflare Worker version URL alone does not provide that isolation. Do not copy production credentials. Leave runtime signing enabled; verify that the required production signer is configured separately before considering a rollout. Anonymous Studio only checks the route/auth boundary; this does not prove real login, GitHub publishing or editorial mutations.

Compare Wrangler dry-run uploads using identical generated Worker options; gzip is informational and public assets are separate from the executable Worker. Local build/startup measurements do not measure hosted deploy time or visitor latency.
