# Schachfreunde runtime verification

The fast per-PR gate is `pnpm verify`: lint, content structure and media checks, types, and unit tests. Keep nuLiga HTML/cache tests fixture-backed and avoid contacting the league in the CI gate.

For deployment-sensitive changes, build the Cloudflare Worker with the documented public site URL, run the generated Worker with local Wrangler (not `--remote`), then run `node scripts/check-worker-runtime.mjs http://127.0.0.1:39143`. Use a fresh local D1/KV state first, then repeat against warm state. Run `node scripts/validate-generated-output.mjs` as part of the production-build gate. The runtime script is localhost-only and never opens OAuth, writes content, or calls the league directly. It does not prove Studio publish/authentication, production binding credentials, preview indexing, locale parity, or edge CPU.

For browser behavior, keep one representative article and contact route as stable fixtures: Chromium desktop and 390 px mobile, check client navigation, native keyboard anchors, article heading/TOC and clipboard behavior, no hydration errors, and no horizontal overflow. Keep screenshots as opt-in review artifacts from a real local Worker or exact preview, not visual snapshot gates across machines.

Run a separate scheduled/manual browser smoke for the real preview or live site, only with read-safe checks: public RSS/sitemap/canonical, training content, no 500s, and report external nuLiga data separately from the site's fixture tests. No production Studio writes or OAuth in CI.

