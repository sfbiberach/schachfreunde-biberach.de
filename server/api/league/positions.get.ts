import sources, { weeklyFixturesEnabled } from '#team-league-sources'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'
import { archivedSchedule, currentSchedule } from '../../utils/league/scheduleSeasons'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (!weeklyFixturesEnabled || getQuery(event).fixtures !== '1') {
    return readLeaguePositions(sources)
  }
  const { season } = getQuery(event)
  if (season !== undefined) {
    return { schedule: await archivedSchedule(event, sources, season) }
  }
  return currentSchedule(event, sources)
})
