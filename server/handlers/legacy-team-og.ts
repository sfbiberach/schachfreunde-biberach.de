import { createError, defineHandler, getRequestURL } from 'nuxt/server'
import legacyTeamOgAssets from '../../docs/legacy-team-og-assets.json'

interface AssetRequest extends Request {
  runtime?: { cloudflare?: { env?: { ASSETS?: { fetch: typeof fetch } } } }
}

const legacyRoutes = new Map(legacyTeamOgAssets.map(asset => [asset.path, asset.filename]))

export default defineHandler(async (event) => {
  const request = getRequestURL(event)
  const filename = legacyRoutes.get(request.pathname)
  if (!filename || request.search) {
    throw createError({ statusCode: 404 })
  }

  const assets = (event.req as AssetRequest).runtime?.cloudflare?.env?.ASSETS
  if (!assets) {
    throw createError({ statusCode: 503, statusMessage: 'Static assets binding unavailable' })
  }

  return assets.fetch(new URL(`/_og/legacy-team/${filename}`, request), { method: event.req.method })
})
