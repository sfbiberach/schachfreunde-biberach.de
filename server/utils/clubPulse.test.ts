import type { LeagueMatch, LeagueTeamSnapshot } from '~~/shared/types/league'
import { createApp, defineEventHandler, setResponseHeader, setResponseStatus, toWebHandler } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildClubPulseResponse } from './clubPulse'

function createSnapshot(name: string, matches: LeagueMatch[]): LeagueTeamSnapshot {
  return {
    schemaVersion: 1,
    sourceUrl: `https://example.com/${name}`,
    fetchedAt: '2026-07-15T10:00:00.000Z',
    season: '2026/27',
    team: { name, competition: 'Testliga' },
    players: [],
    matches,
  }
}

describe('buildClubPulseResponse', () => {
  it('selects and orders the nearest fixtures and latest results', () => {
    const response = buildClubPulseResponse({
      today: '2026-07-15',
      generatedAt: '2026-07-15T10:00:00.000Z',
      configuredTeams: 3,
      teams: [
        {
          path: '/mannschaften/mannschaft-1',
          title: '1. Mannschaft',
          snapshot: createSnapshot('SF HN-Biberach 1', [
            { id: 'old', date: '2026-07-10', home: 'A', away: 'B', status: 'finished', result: '4:4' },
            { id: 'next-2', date: '2026-07-20', home: 'A', away: 'B', status: 'scheduled' },
          ]),
        },
        {
          path: '/mannschaften/jugend-1',
          title: '1. Jugendmannschaft',
          snapshot: createSnapshot('SF HN-Biberach Jugend 1', [
            { id: 'latest', date: '2026-07-13', home: 'Biberach', away: 'C', status: 'finished', result: '5:1' },
            { id: 'next-1', date: '2026-07-18', home: 'C', away: 'Biberach', status: 'scheduled' },
            { id: 'past-scheduled', date: '2026-07-01', home: 'C', away: 'D', status: 'scheduled' },
          ]),
        },
      ],
    })

    expect(response.configuredTeams).toBe(3)
    expect(response.availableTeams).toBe(2)
    expect(response.upcomingMatches.map(entry => entry.match.id)).toEqual(['next-1', 'next-2'])
    expect(response.recentMatches.map(entry => entry.match.id)).toEqual(['latest', 'old'])
    expect(response.recentMatches[0]?.team.path).toBe('/mannschaften/jugend-1')
  })

  it('includes the full latest weekend without spilling into the prior Sunday', () => {
    const matches: LeagueMatch[] = [
      ['previous-sunday', '2026-11-29'],
      ['saturday-1', '2026-12-05'],
      ['saturday-2', '2026-12-05'],
      ['sunday-1', '2026-12-06'],
      ['sunday-2', '2026-12-06'],
      ['future', '2026-12-12'],
    ].map(([id, date]) => ({ id: id!, date: date!, home: 'A', away: 'B', status: 'finished', result: '4:4' }))
    const response = buildClubPulseResponse({
      today: '2026-12-06',
      generatedAt: '2026-12-06T19:00:00.000Z',
      teams: [
        { path: '/mannschaften/1', title: '1. Mannschaft', snapshot: createSnapshot('A', matches) },
        { path: '/mannschaften/2', title: '2. Mannschaft', snapshot: createSnapshot('B', [matches[3]!]) },
      ],
    })
    expect(response.recentMatches).toHaveLength(3)
    expect(response.resultWindow).toMatchObject({ from: '2026-12-05', to: '2026-12-06' })
    expect(response.resultWindow?.matches.map(({ match }) => match.id))
      .toEqual(['sunday-1', 'sunday-2', 'saturday-1', 'saturday-2'])
  })

  it('shows the latest weekday by itself, even when a weekend result was recent', () => {
    const response = buildClubPulseResponse({
      today: '2026-12-10',
      generatedAt: '2026-12-10T19:00:00.000Z',
      teams: [{
        path: '/mannschaften/1',
        title: '1. Mannschaft',
        snapshot: createSnapshot('A', [
          { id: 'sunday', date: '2026-12-06', home: 'A', away: 'B', status: 'finished', result: '4:4' },
          { id: 'weekday', date: '2026-12-09', home: 'A', away: 'C', status: 'finished', result: '5:3' },
        ]),
      }],
    })
    expect(response.resultWindow).toMatchObject({ from: '2026-12-09', to: '2026-12-09' })
    expect(response.resultWindow?.matches.map(({ match }) => match.id)).toEqual(['weekday'])
  })

  it('returns an empty pulse when no league source is available', () => {
    expect(buildClubPulseResponse({
      teams: [],
      today: '2026-07-15',
      generatedAt: '2026-07-15T10:00:00.000Z',
    })).toMatchObject({
      configuredTeams: 0,
      availableTeams: 0,
      upcomingMatches: [],
      recentMatches: [],
    })
  })
})

const { queryCollection } = vi.hoisted(() => ({ queryCollection: vi.fn() }))
vi.mock('@nuxt/content/server', () => ({ queryCollection }))
vi.mock('#team-league-sources', () => ({ useBuildTeamRoster: false, default: {} }))
vi.mock('./league/discoverSeasons', () => ({ currentLeagueSource: async (_event: unknown, source: unknown) => source }))

describe('club pulse API availability', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([
    { available: 0, status: 503, cache: 'no-store' },
    { available: 1, status: 200, cache: 'no-store' },
    { available: 2, status: 200, cache: 'public, max-age=300' },
    { available: 2, status: 200, cache: 'no-store', matchday: true },
  ])('returns $status with $available of 2 teams available', async ({ available, status, cache, matchday }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-07-15T12:00:00Z'))
    const pages = [1, 2].map(number => ({
      path: `/mannschaften/mannschaft-${number}`,
      title: `${number}. Mannschaft`,
      league: { teamName: `SF HN-Biberach ${number}` },
    }))
    queryCollection.mockReturnValue({
      where: () => ({
        select: () => ({ all: async () => pages }),
      }),
    })
    vi.stubGlobal('defineEventHandler', defineEventHandler)
    vi.stubGlobal('setResponseHeader', setResponseHeader)
    vi.stubGlobal('setResponseStatus', setResponseStatus)
    vi.stubGlobal('getCachedLeagueTeam', async (_event: unknown, source: { teamName: string }) => {
      if (!pages.slice(0, available).some(page => page.league.teamName === source.teamName)) {
        throw new Error('Simulated upstream failure')
      }
      return createSnapshot(source.teamName, matchday
        ? [{
            id: 'm1',
            date: '2026-07-15',
            time: '10:00',
            status: 'scheduled',
            home: source.teamName,
            away: 'Other',
          }]
        : [])
    })

    const { default: handler } = await import('../api/club-pulse.get')
    const app = createApp().use('/api/club-pulse', handler)
    const response = await toWebHandler(app)(new Request('http://localhost/api/club-pulse'))
    expect(response.status).toBe(status)
    expect(response.headers.get('Cache-Control')).toBe(cache)
    expect(await response.json()).toMatchObject({
      configuredTeams: 2,
      availableTeams: available,
      recentMatches: [],
    })
  })
})
