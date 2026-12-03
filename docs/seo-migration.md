# Nuxt SEO 6 migration validation

Local candidate on main 469b58b1; Nitro 2.14.0, Nuxt Content, team rendering and Studio remain unchanged. SEO is 6.1.0 and OG Image is 7.3.1. New AI Ready and Skew Protection are disabled to preserve the existing public surface. Link Checker still runs; this candidate does not check external links during build.

## Reproduce the static compatibility set

Keep a detached checkout of 469b58b1, install its exact lockfile with `pnpm install --frozen-lockfile`, and run `pnpm build` with `NUXT_SITE_URL` set to the canonical production origin. Run `node scripts/snapshot-legacy-og.mjs <baseline .output/public path> 469b58b1f1af0df3e1fccd77c22a0759e330b251` from this candidate. This copies only local PNGs that same-origin, indexable, prerendered pages actually reference in their Open Graph metadata. It fails on missing/unexpected URLs, invalid PNGs, ambiguous overwrites and inventory/size limits. The checked-in SHA-256 manifest records the 48 files and the public canonical routes that reference them.

The known historic article image `/_og/s/o_58315454ce6f11a7.png` is a static path, not a signed runtime path. One targeted public GET confirmed its exact bytes match the reconstructed baseline and the candidate. All 48 legacy assets returned 200 image/png with manifest SHA-256 on the local candidate Worker. No live verification of all 48 original bodies was performed.

## Local validation

Frozen install, `pnpm verify` (43 tests), nitro Cloudflare build/generate validator and nine local Worker checks cold and warm passed. Robots bodies identical; sitemap contained the same 81 URLs and RSS the same 36 items. The four sampled content pages kept title, description, canonical, robot metadata, schema types and body text; their new prerendered images responded 200.

The separate offline Link Checker 6 fixture passed a valid link and rejected an intentionally broken one with exit status 1. The website build did not show the old raw-fetch error.

## Dynamic continuity and release gate

With the existing synthetic nuLiga HTML fixtures, disposable local D1/KV, isolated Miniflare outbound service and a generated test-only app secret, both versions served the published team through the API and SSR, and each renderer's own dynamic `/_og/d/…` route returned a PNG. The exact v6-generated dynamic URL returned **403 on v7**. The two renderer versions use different signing arrangements; the fixture does not establish a production signer relationship. Anonymous Studio was checked only, not a real sign-in, draft publishing, or editorial mutation.

The six current public team pages were read once to collect each explicitly advertised same-origin PNG. Their signed URLs are too long for ordinary filesystem path components, so the Worker registers only these six exact paths for GET and HEAD and serves their byte-identical short static files via the existing ASSETS binding. The file names contain the SHA-256 of the original path. No signatures are verified by the aliases, generated, disabled, or generalized; ordinary v7 handling is unchanged for every other URL. The local Worker returned exact 200 responses and verified hashes for all six; changing a signed-path character still returned 403, adding a query returned 404, and POST returned 403. Reproduce with `node scripts/check-legacy-team-og.mjs http://127.0.0.1:39163`. These aliases cover only the six observed current links, not older, expired or unobservable URLs.

Before rollout, verify host-side presence of the documented v7 `NUXT_APP_SECRET` without reading it. Keep dynamic protection enabled. Do not recover old signing credentials or implement a catch-all. This branch does not configure or deploy production.

## Local performance

Wrangler dry run, KiB raw/gzip: 8920.32/2943.57 baseline and 8961.99/2958.10 final candidate. The static compatibility images add 5,067,032 bytes for articles and 368,587 bytes for the six team aliases to the asset set, separately from executable Worker size. Nuxt reported 81 s versus 72 s in one local pair; that alone does not establish a build-speed improvement. Alternating local Wrangler startup profiles were 75.9/76.5 ms active CPU baseline and 72.6/77.4 ms candidate; not an observable win in two runs. None of these measure production or visitor latency.

Guides: [Nuxt SEO v6](https://nuxtseo.com/docs/nuxt-seo/migration-guide/v5-to-v6), [OG Image v7](https://nuxtseo.com/docs/og-image/migration-guide/v7).
