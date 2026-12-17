import sources from '#team-league-sources'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'
import { archivedSchedule, currentSchedule, directoryPreview } from '../../utils/league/scheduleSeasons'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { fixtures, season } = getQuery(event)
  if (fixtures === 'preview') {
    return directoryPreview(sources, event)
  }
  if (fixtures !== '1') {
    return readLeaguePositions(sources)
  }
  if (season !== undefined) {
    return { schedule: await archivedSchedule(event, sources, season) }
  }
  const { cacheSeconds, ...result } = await currentSchedule(event, sources)
  if (cacheSeconds) {
    setResponseHeader(event, 'Cache-Control', `private, max-age=${cacheSeconds}, must-revalidate`)
  }
  return result
})
