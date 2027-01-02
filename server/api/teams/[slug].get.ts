import sources from '#team-league-sources'
import { currentLeagueSource, historicalLeagueSource, isLeagueSeason } from '../../utils/league/discoverSeasons'
import { recordSeasonAvailability } from '../../utils/league/seasonAvailability'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') ?? ''
  const path = `/mannschaften/${slug}`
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
      recordSeasonAvailability(event, slug, season, 'unavailable')
      throw createError({ statusCode: 404, statusMessage: 'No verified team data for this season' })
    }
    const data = await getCachedLeagueTeam(event, archived, { includeStandings: true })
    recordSeasonAvailability(event, slug, season, data.matches.length ? 'available' : 'unavailable')
    if (!data.matches.length) {
      throw createError({ statusCode: 404, statusMessage: 'No verified team data for this season' })
    }
    return { ...data, groupUrl: archived.groupUrl }
  }

  const current = await currentLeagueSource(event, fallback)
  try {
    const data = await getCachedLeagueTeam(event, current, { includeStandings: true })
    if (data.matches.length > 0) {
      recordSeasonAvailability(event, slug, data.season, 'available')
    }
    if (data.matches.length > 0 || current.season === fallback.season) {
      return { ...data, groupUrl: current.groupUrl }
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
  const data = await getCachedLeagueTeam(event, previous ?? fallback, { includeStandings: true })
  if (data.matches.length > 0) {
    recordSeasonAvailability(event, slug, data.season, 'available')
  }
  return { ...data, groupUrl: (previous ?? fallback).groupUrl }
})
