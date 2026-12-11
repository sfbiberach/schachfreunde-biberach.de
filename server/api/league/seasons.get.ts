import sources from '#team-league-sources'
import { listArchivedLeagueSeasons } from '../../utils/league/discoverSeasons'
import { readSeasonAvailability } from '../../utils/league/seasonAvailability'

export default defineEventHandler(async (event) => {
  const { team, discover } = getQuery(event)
  const slug = typeof team === 'string' ? team : ''
  const path = `/mannschaften/${slug}`
  const source = Object.hasOwn(sources, path) ? sources[path] : undefined
  if (!source) {
    throw createError({ statusCode: 404, statusMessage: 'Team not found' })
  }
  const verified = await readSeasonAvailability(slug)
  const seasons = Object.keys(verified).filter(season => verified[season] === 'available').sort().reverse()
  if (discover === 'true') {
    const archive = await listArchivedLeagueSeasons(event, source)
    return { seasons, unverified: archive.filter(season => !verified[season]) }
  }
  return { seasons }
})
