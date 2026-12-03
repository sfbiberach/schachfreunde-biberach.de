import { createError, defineHandler, getRequestURL } from 'nuxt/server'
import legacyTeamOgAssets from '../../docs/legacy-team-og-assets.json'

const legacyRoutes = new Map(legacyTeamOgAssets.map(asset => [asset.path, asset.filename]))

export default defineHandler((event) => {
  const request = getRequestURL(event)
  const filename = legacyRoutes.get(request.pathname)
  if (!filename || request.search || !['GET', 'HEAD'].includes(event.req.method)) {
    throw createError({ statusCode: 404 })
  }

  return new Response(null, {
    status: 302,
    headers: { location: `/_og/legacy-team/${filename}` },
  })
})
