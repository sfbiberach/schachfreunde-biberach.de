import sources from '#team-league-sources'
import { currentLeagueSource, historicalLeagueSource, isLeagueSeason } from '../../utils/league/discoverSeasons'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  const path = `/mannschaften/${slug ?? ''}`
  const fallback = Object.hasOwn(sources, path) ? sources[path] : undefined
  if (!fallback) {
    throw createError({ statusCode: 404, statusMessage: 'Team league data not found' })
  }

  const season = getQuery(event).season
  if (season !== undefined) {
    if (typeof season !== 'string' || !isLeagueSeason(season)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid season' })
    }
    const archived = season === fallback.season ? fallback : await historicalLeagueSource(event, fallback, season)
    if (!archived) {
      throw createError({ statusCode: 404, statusMessage: 'No verified team data for this season' })
    }
    return getCachedLeagueTeam(event, archived)
  }

  const current = await currentLeagueSource(event, fallback)
  try {
    const data = await getCachedLeagueTeam(event, current)
    if (data.matches.length > 0 || current.season === fallback.season) {
      return data
    }
  }
  catch (error) {
    if (current.season === fallback.season) {
      throw error
    }
  }
  const previousYear = Number(current.season.slice(0, 4)) - 1
  const previousSeason = `${previousYear}/${String(previousYear + 1).slice(-2)}`
  const previous = previousSeason === fallback.season ? fallback : await historicalLeagueSource(event, fallback, previousSeason)
  return getCachedLeagueTeam(event, previous ?? fallback)
})
