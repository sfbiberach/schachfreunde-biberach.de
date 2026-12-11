import type { LeagueSource } from '~~/shared/types/league'
import type { ClubPulseTeamInput } from '../utils/clubPulse'
import { queryCollection } from '@nuxt/content/server'
import sources, { useBuildTeamRoster } from '#team-league-sources'
import { hasOpenLeagueResultInRefreshWindow } from '../../shared/constants/league'
import { buildClubPulseResponse } from '../utils/clubPulse'
import { currentLeagueSource } from '../utils/league/discoverSeasons'

function getBerlinDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)

  const values = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  // The isolated review can use the same published sources as /api/teams.
  const configuredPages = useBuildTeamRoster
    ? Object.entries(sources).map(([path, league]) => ({ path, title: league.title, league }))
    : (await queryCollection(event, 'team')
        .where('published', '=', true)
        .select('path', 'title', 'league', 'published')
        .all()).filter(page => page.league)
  const snapshots = await Promise.allSettled(
    configuredPages.map(async page => getCachedLeagueTeam(event, await currentLeagueSource(event, page.league as LeagueSource))),
  )

  const teams = snapshots.reduce<ClubPulseTeamInput[]>((result, settled, index) => {
    const page = configuredPages[index]
    if (settled.status === 'fulfilled' && page) {
      result.push({
        path: page.path,
        title: page.title,
        snapshot: settled.value,
      })
    }
    return result
  }, [])

  if (!teams.length) {
    setResponseStatus(event, 503)
  }
  else if (teams.length === configuredPages.length && !teams.some(({ snapshot }) => hasOpenLeagueResultInRefreshWindow(snapshot))) {
    // The snapshots already have SWR; do not let an extra six-hour HTTP window hide a match-day refresh.
    setResponseHeader(event, 'Cache-Control', 'public, max-age=300')
  }

  return buildClubPulseResponse({
    teams,
    configuredTeams: configuredPages.length,
    today: getBerlinDateKey(),
    generatedAt: new Date().toISOString(),
  })
})
