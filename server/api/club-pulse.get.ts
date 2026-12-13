import type { LeagueSource } from '~~/shared/types/league'
import type { ClubPulseTeamInput } from '../utils/clubPulse'
import { queryCollection } from '@nuxt/content/server'
import sources, { useBuildTeamRoster, weeklyFixturesEnabled } from '#team-league-sources'
import { berlinLeagueTime, currentLeagueSeason, isLeagueSnapshotStale } from '../../shared/constants/league'
import { buildClubPulseResponse, canCacheClubPulse } from '../utils/clubPulse'
import { currentLeagueSource } from '../utils/league/discoverSeasons'

const cacheSeconds = 300

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  // The prerendered staging homepage already uses the published build roster.
  const summary = weeklyFixturesEnabled && getQuery(event).view === 'summary'
  const configuredPages = useBuildTeamRoster || summary
    ? Object.entries(sources).map(([path, league]) => ({ path, title: league.title, league }))
    : (await queryCollection(event, 'team')
        .where('published', '=', true)
        .select('path', 'title', 'league', 'published')
        .all()).filter(page => page.league)
  const snapshots = await Promise.allSettled(
    configuredPages.map(async page => getCachedLeagueTeam(event, await currentLeagueSource(event, page.league as LeagueSource), { waitForRefresh: true })),
  )

  const now = Date.now()
  const teams = snapshots.reduce<ClubPulseTeamInput[]>((result, settled, index) => {
    const page = configuredPages[index]
    if (settled.status === 'fulfilled' && page) {
      if (summary && (settled.value.season !== currentLeagueSeason(now) || isLeagueSnapshotStale(settled.value, now))) {
        return result
      }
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
  else if (teams.length === configuredPages.length && canCacheClubPulse(teams, now, cacheSeconds)) {
    setResponseHeader(event, 'Cache-Control', `public, max-age=${cacheSeconds}`)
  }

  const response = buildClubPulseResponse({
    teams,
    configuredTeams: configuredPages.length,
    today: berlinLeagueTime(now).date,
    generatedAt: new Date(now).toISOString(),
    includeFixtures: summary || (weeklyFixturesEnabled && getQuery(event).fixtures === '1'),
  })
  if (summary) {
    const { week, generatedAt, availableTeams, upcomingMatches } = response
    return { week, generatedAt, availableTeams, upcomingMatches: upcomingMatches.slice(0, 1) }
  }
  return response
})
