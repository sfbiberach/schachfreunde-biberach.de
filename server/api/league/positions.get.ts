import type { ClubPulseTeamInput } from '../../utils/clubPulse'
import sources, { weeklyFixturesEnabled } from '#team-league-sources'
import { berlinLeagueTime } from '../../../shared/constants/league'
import { clubSchedule } from '../../utils/clubPulse'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'

import { archivedSchedule } from '../../utils/league/scheduleSeasons'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (!weeklyFixturesEnabled || getQuery(event).fixtures !== '1') {
    return readLeaguePositions(sources)
  }
  const { season } = getQuery(event)
  if (season !== undefined) {
    return { schedule: await archivedSchedule(event, sources, season) }
  }
  const teams: ClubPulseTeamInput[] = []
  const positions = await readLeaguePositions(sources, Date.now(), (path, snapshot, historyOnly) => {
    teams.push({ path, title: sources[path]!.title, snapshot, historyOnly })
  }, event)
  const now = Date.now()
  const schedule = clubSchedule(teams, berlinLeagueTime(now).date, now, Object.keys(sources).length)
  return { positions, schedule: schedule.weeks() }
})
