import legacyTeamOgAssets from '../../docs/legacy-team-og-assets.json'

const legacyRoutes = new Map(legacyTeamOgAssets.map(asset => [asset.path, asset.filename]))

export default defineEventHandler(async (event) => {
  const request = getRequestURL(event)
  const filename = legacyRoutes.get(request.pathname)
  if (!filename || request.search) {
    throw createError({ statusCode: 404 })
  }

  const assets = event.context.cloudflare?.env?.ASSETS
  if (!assets) {
    throw createError({ statusCode: 503, statusMessage: 'Static assets binding unavailable' })
  }

  return assets.fetch(new URL(`/_og/legacy-team/${filename}`, request), { method: event.method })
})
