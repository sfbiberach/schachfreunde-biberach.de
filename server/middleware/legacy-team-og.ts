import { defineHandler, getRequestURL } from 'nuxt/server'
import legacyTeamOgAssets from '../../docs/legacy-team-og-assets.json'

const legacyRoutes = new Map(legacyTeamOgAssets.map(asset => [asset.path, asset.filename]))

// Nitro runs scanned middleware before module-registered middleware. These
// exact legacy URLs point to public archives and need no runtime image signing.
export default defineHandler((event) => {
  if (!['GET', 'HEAD'].includes(event.req.method) || event.req.url.includes('?')) {
    return
  }

  const filename = legacyRoutes.get(getRequestURL(event).pathname)
  if (filename) {
    return new Response(null, {
      status: 302,
      headers: { location: `/_og/legacy-team/${filename}` },
    })
  }
})
