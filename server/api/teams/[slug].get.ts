import sources from '#team-league-sources'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  if (!slug) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Team slug is required',
    })
  }

  const path = `/mannschaften/${slug}`
  const source = Object.hasOwn(sources, path) ? sources[path] : undefined
  if (!source) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Team league data not found',
    })
  }

  return getCachedLeagueTeam(event, source)
})
