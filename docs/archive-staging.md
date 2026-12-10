# Schachfreunde archive staging

The public Git branch staging/archive is linked only to the separate
schachfreunde-biberach-de-staging Worker. Do not merge this branch into main
or use it to configure the live Worker.

Cloudflare Workers Builds runs:

- Build: node scripts/staging-workers-build.mjs build
- Deploy: node scripts/staging-workers-build.mjs deploy

Builds are restricted to staging/archive. Preview builds for other branches and
pull requests are off. Keep the project's root directory at /.

Configure NODE_VERSION and PNPM_VERSION to match the tested project toolchain.
Configure SFB_STAGING_D1_DATABASE_ID and SFB_STAGING_KV_NAMESPACE_ID with the
existing test bindings, and SFB_PRODUCTION_D1_DATABASE_ID and
SFB_PRODUCTION_KV_NAMESPACE_ID only as a deny list. Do not add production
credentials to the test builder. The build creates a fresh staging signing key.

The root Wrangler file is a name marker for Workers Builds. The launcher
uses only the verified generated staging manifest. It verifies the Worker
name, canonical staging entry point, isolated D1 and KV, and no additional
routing or previews. Leave the live deployment and its branch mapping alone.

After a build, check /chronik on the staging host, verify the default
article filter and the separate source notices, and confirm the live Worker
version did not change.

## Archive text verification

Archive articles from external sources are transcriptions, not reconstructions.
Compare the original title, complete text (including continuations), section order
and any author credit against the linked source. Preserve wording and attach a
precise source citation. The club has confirmed republication of its own reports
from Biberacher Nachrichten on Test and GitHub, not unrelated contributions.

Only set both `archiveArticle: true` and `archiveOriginal: true` after that check.
Unverified items are source notices with no Markdown body; the source link and
date remain accessible. Keep unsupported entries out of the public archive until
the original can be recovered. Previously published Vereinsblog reports use their
existing collection, not the external-source import workflow.

The Chronicle is a separate section under `/chronik` on staging. Old `/blog/archiv` links redirect there with their query and article path intact.

The timeline above the Chronicle is curated in `app/utils/chronicleMilestones.ts`. Use the year of the event, cite it by linking to an existing readable Chronicle entry, and keep the article body unchanged. The full article catalogue below is independent of the timeline.

Blog and Chronik link to each other using the same compact page links as the team pages, in the standard page hero links slot. Chronik is not a top-level header or footer item. The Blog RSS feed stays next to the article count. On article pages, authors and source links share the ordinary header metadata row in that order; the row wraps as needed on narrow screens.

“Zum Jahr springen” anchors the card window instead of filtering the catalogue. It initially shows up to 18 consecutive cards; “Mehr davor laden” and “Mehr laden” expand in batches of 24. The year and expanded range live in the URL. The catalogue contains card metadata only, not article bodies.

The milestone carousel is shown newest first. Broad topic filters can overlap; detailed archival tags remain searchable and old URLs for individual tags still work. “Jahr wählen” is a placeholder, not a menu option.
