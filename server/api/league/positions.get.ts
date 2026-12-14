import type { ClubPulseTeamInput } from '../../utils/clubPulse'
import sources, { weeklyFixturesEnabled } from '#team-league-sources'
import { berlinLeagueTime } from '../../../shared/constants/league'
import { clubSchedule } from '../../utils/clubPulse'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (!weeklyFixturesEnabled || getQuery(event).fixtures !== '1') {
    return readLeaguePositions(sources)
  }
  const now = Date.now()
  const teams: ClubPulseTeamInput[] = []
  const positions = await readLeaguePositions(sources, now, (path, snapshot, resultsOnly) => {
    teams.push({ path, title: sources[path]!.title, snapshot, resultsOnly })
  })
  const schedule = clubSchedule(teams, berlinLeagueTime(now).date, now, Object.keys(sources).length)
  return { positions, schedule: schedule.weeks() }
})
