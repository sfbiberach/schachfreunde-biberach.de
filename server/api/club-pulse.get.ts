import type { LeagueSource } from '~~/shared/types/league'
import type { ClubPulseTeamInput } from '../utils/clubPulse'
import { queryCollection } from '@nuxt/content/server'
import sources, { useBuildTeamRoster, weeklyFixturesEnabled } from '#team-league-sources'
import { berlinLeagueTime } from '../../shared/constants/league'
import { buildClubPulseResponse, canCacheClubPulse } from '../utils/clubPulse'
import { currentLeagueSource } from '../utils/league/discoverSeasons'

const cacheSeconds = 300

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
    configuredPages.map(async page => getCachedLeagueTeam(event, await currentLeagueSource(event, page.league as LeagueSource), { waitForRefresh: true })),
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

  const now = Date.now()
  if (!teams.length) {
    setResponseStatus(event, 503)
  }
  else if (teams.length === configuredPages.length && canCacheClubPulse(teams, now, cacheSeconds)) {
    setResponseHeader(event, 'Cache-Control', `public, max-age=${cacheSeconds}`)
  }

  return buildClubPulseResponse({
    teams,
    configuredTeams: configuredPages.length,
    today: berlinLeagueTime(now).date,
    generatedAt: new Date(now).toISOString(),
    includeFixtures: weeklyFixturesEnabled && getQuery(event).fixtures === '1',
  })
})
