import sources from '#team-league-sources'
import { berlinLeagueTime, currentLeagueSeason } from '../../../shared/constants/league'
import { directoryFixtures } from '../../utils/clubPulse'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'
import { archivedSchedule, currentSchedule } from '../../utils/league/scheduleSeasons'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { fixtures, season } = getQuery(event)
  if (fixtures === 'preview') {
    // The directory reads the very same cache entries as the ranks, without a provider refresh.
    const { positions, schedule } = await currentSchedule(undefined, sources)
    const now = Date.now()
    const games = directoryFixtures(schedule.weeks.flatMap(week => week.fixtures ?? []), berlinLeagueTime(now).date)
    return { positions, games, season: currentLeagueSeason(now) }
  }
  if (fixtures !== '1') {
    return readLeaguePositions(sources)
  }
  if (season !== undefined) {
    return { schedule: await archivedSchedule(event, sources, season) }
  }
  return currentSchedule(event, sources)
})
