import type { LeagueMatch, LeagueTeamSnapshot } from '~~/shared/types/league'
import { createApp, defineEventHandler, getQuery, setResponseHeader, setResponseStatus, toWebHandler } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { leagueFixtureLabel } from '../../app/utils/league'
import { berlinLeagueTime, currentLeagueSeason } from '../../shared/constants/league'
import { buildClubPulseResponse, canCacheClubPulse, directoryFixtures } from './clubPulse'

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

describe('team directory timeline', () => {
  const match = { path: '/mannschaften/mannschaft-1', home: 'Biberach 1', own: 'Biberach 1', away: 'Gast' }
  const results = [1, 2, 3, 4, 5].map(day => ({ ...match, date: `2026-12-0${day}`, result: '5:3' }))
  const today = { ...match, date: '2026-12-17', time: '10:00' }
  const next = Array.from({ length: 8 }, (_, i) => ({ ...match, date: `2027-01-0${i + 1}` }))

  it('keeps the most recent scores and today even after kickoff, skipping overdue unscored fixtures', () => {
    const games = [...results, { ...match, date: '2026-12-16' }, today, ...next]
    expect(directoryFixtures(games, today.date)).toEqual([...results.slice(-2), today, ...next.slice(0, 5)])
  })

  it('handles the start, the end and an unavailable season without inventing fixtures', () => {
    expect(directoryFixtures(next, today.date)).toEqual(next.slice(0, 6))
    expect(directoryFixtures(results, today.date)).toEqual(results.slice(-4))
    expect(directoryFixtures([], today.date)).toEqual([])
  })
})

describe('buildClubPulseResponse', () => {
  it('never advertises a cancelled match as an upcoming game or a recent score', () => {
    const match = { id: '1', home: 'A', away: 'B', date: '2026-07-13', result: 'Abgesagt' }
    const snapshot = createSnapshot('A', [
      { ...match, status: 'finished' },
      { ...match, id: '2', status: 'scheduled' },
    ])
    const response = buildClubPulseResponse({
      today: match.date,
      generatedAt: '2026-07-13T10:00:00Z',
      teams: [{ title: 'Test', path: '/mannschaften/mannschaft-1', snapshot }],
    })
    expect(response.upcomingMatches).toEqual([])
    expect(response.recentMatches).toEqual([])
    expect(response.resultWindow).toBeUndefined()
  })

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

  it('keeps finished, pending, upcoming and idle teams in one Berlin week, keyed by team path', () => {
    const generatedAt = '2026-12-12T23:15:00Z' // Sunday in Berlin
    const name = 'SF HN-Biberach 2'
    function game(id: string, date: string, result?: string, time = '10:00'): LeagueMatch {
      return { id, date, time, home: name, away: id, status: result ? 'finished' : 'scheduled', result }
    }
    function team(path: string, matches: LeagueMatch[]) {
      return { path, title: path, snapshot: { ...createSnapshot(name, matches), fetchedAt: generatedAt } }
    }
    const latest = game('latest', '2026-12-12', '0 : 4', '15:00')
    const adult = team('/adult-2', [
      latest,
      latest,
      game('earlier', '2026-12-12', '2:2'),
      game('later', '2026-12-13'),
      { ...latest, id: 'wrong', time: '19:00', home: 'Another team' },
    ])
    const youth = team('/youth-2', [game('latest', '2026-12-13')])
    const waiting = team('/waiting', [game('pending', '2026-12-07')])
    const idle = team('/idle', [game('before', '2026-12-06', '4:4'), game('after', '2026-12-14')])
    const old = team('/old', [latest])
    old.snapshot.season = '2025/26'
    const response = buildClubPulseResponse({
      teams: [youth, adult, idle, waiting, old],
      configuredTeams: 6,
      today: '2026-12-13',
      generatedAt,
      limit: 1,
    })
    expect(response.week).toMatchObject({ from: '2026-12-07', to: '2026-12-13', previous: false })
    const { teams } = response.week
    expect(teams['/adult-2']).toMatchObject({ count: 3, match: { away: 'latest', result: '0 : 4' } })
    expect(teams['/youth-2']?.match.result).toBeUndefined()
    expect(leagueFixtureLabel(teams['/youth-2']!.match)).toContain('10:00')
    expect(leagueFixtureLabel(teams['/waiting']!.match)).toContain('10:00')
    expect(teams['/idle']).toBeNull()
    expect(teams['/old']).toBeUndefined()
    expect(teams['/missing']).toBeUndefined()
  })

  it('keeps the latest dated week through a break without inventing byes or mixing weeks', () => {
    const generatedAt = '2026-03-29T22:10:00Z' // Monday after the Berlin DST change
    function game(date: string, result?: string): LeagueMatch {
      return { id: date, date, home: 'A', away: 'B', status: result ? 'finished' : 'scheduled', result }
    }
    const teams = Array.from({ length: 6 }, (_, index) => ({
      path: `/team-${index}`,
      title: 'Test',
      snapshot: {
        ...createSnapshot('A', [game(index ? '2026-03-22' : '2026-03-29', '1:3'), game('2026-04-06')]),
        fetchedAt: generatedAt,
        season: '2025/26',
      },
    }))
    const options = { teams, configuredTeams: 6, today: '2026-03-30', generatedAt }
    const { week } = buildClubPulseResponse(options)
    expect(week).toMatchObject({ from: '2026-03-23', to: '2026-03-29', previous: true })
    expect(week.teams['/team-0']?.match.result).toBe('1:3')
    expect(week.teams['/team-1']).toBeNull()
    const partial = buildClubPulseResponse({ ...options, teams: teams.slice(1) }).week
    expect(partial.to).toBe('2026-03-22')
    expect(partial.teams['/team-0']).toBeUndefined()
    teams[0]!.snapshot.matches.push(game('2026-04-05'))
    expect(buildClubPulseResponse(options).week.to).toBe('2026-03-29')
    teams[0]!.snapshot.matches.push(game('2026-03-30'))
    expect(buildClubPulseResponse(options).week).toMatchObject({ from: '2026-03-30', to: '2026-04-05', previous: false })
    teams[0]!.snapshot.matches = [game('2026-03-29', '1:3')]
    expect(buildClubPulseResponse(options).week.teams['/team-0']?.match.result).toBe('1:3')
    teams[0]!.snapshot.matches = []
    expect(buildClubPulseResponse(options).week.teams['/team-0']).toBeUndefined()
    teams[0]!.snapshot = { ...teams[1]!.snapshot, fetchedAt: '2026-03-28T12:00:00Z' }
    expect(buildClubPulseResponse(options).week.teams['/team-0']).toBeUndefined()
  })

  it('shows the listed fixture until a score is confirmed and never prints an artificial midnight', () => {
    const match = { date: '2026-12-13', time: '10:00' }
    expect(leagueFixtureLabel(match)).toMatch(/13\.12\..*10:00/u)
    expect(leagueFixtureLabel({ ...match, time: '00:00' })).toBe(leagueFixtureLabel({ date: match.date }))
    expect(leagueFixtureLabel({ date: match.date })).not.toContain(':')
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

describe('berlin match-week handover', () => {
  function game(date: string, time = '10:00', result?: string): LeagueMatch {
    return { id: date + time, date, time, home: 'A', away: 'B', status: result ? 'finished' : 'scheduled', result }
  }

  function select(at: string, ...plans: LeagueMatch[][]) {
    const now = Date.parse(at)
    const teams = plans.map((matches, index) => ({
      path: `/team-${index}`,
      title: 'Test',
      snapshot: { ...createSnapshot('A', matches), fetchedAt: at, season: currentLeagueSeason(now) },
    }))
    const { week } = buildClubPulseResponse({ teams, generatedAt: at, today: berlinLeagueTime(now).date })
    return { ...week, cacheable: canCacheClubPulse(teams, now, 300) }
  }

  const sunday = game('2026-12-13', '10:00', '4:4')
  const following = game('2026-12-20')

  it('keeps Sunday through midnight, prioritises a Monday game and keeps that week after kickoff', () => {
    const games = [following, sunday, game('2026-12-14', '18:30')]
    expect(select('2026-12-13T22:59:59Z', games)).toMatchObject({ to: sunday.date, previous: false, cacheable: false })
    expect(select('2026-12-13T23:00:00Z', games)).toMatchObject({ from: '2026-12-14', previous: false })
    expect(select('2026-12-16T13:00:00Z', games).teams['/team-0']).toMatchObject({ count: 2, match: { date: '2026-12-14' } })
  })

  it('keeps a pending Sunday and a later published result until the Friday threshold', () => {
    const pending = select('2026-12-14T06:00Z', [game(sunday.date), following])
    expect(pending).toMatchObject({ previous: true, to: sunday.date, cacheable: false })
    expect(pending.teams['/team-0']?.match.result).toBeUndefined()
    expect(select('2026-12-14T06:30Z', [sunday, following]).teams['/team-0']?.match.result).toBe('4:4')
    expect(select('2026-12-18T08:54:59Z', [sunday, following]).cacheable).toBe(true)
    expect(select('2026-12-18T08:59:59Z', [sunday, following])).toMatchObject({ previous: true, to: sunday.date, cacheable: false })
    expect(select('2026-12-18T09:00Z', [sunday, following])).toMatchObject({ previous: false, to: following.date })
  })

  it.each([
    ['2026-03-29', '2026-03-27T07:59:59Z', '2026-03-27T08:00Z', '2026-03-22'],
    ['2026-10-25', '2026-10-23T08:59:59Z', '2026-10-23T09:00Z', '2026-10-18'],
    ['2027-01-03', '2027-01-01T08:59:59Z', '2027-01-01T09:00Z', '2026-12-27'],
  ])('uses elapsed hours for %s across the clock or ISO year boundary', (date, before, at, prior) => {
    const games = [game(prior, '10:00', '3:5'), game(date)]
    expect(select(before, games).to).toBe(prior)
    expect(select(at, games).to).toBe(date)
  })

  it('expires the last played week after 14 Berlin calendar days and previews the next real fixture', () => {
    const later = game('2027-01-10')
    expect(select('2026-12-27T22:59:59Z', [sunday, later])).toMatchObject({ to: sunday.date, previous: true })
    expect(select('2026-12-27T23:00Z', [sunday, later])).toMatchObject({ from: '2027-01-04', to: later.date, previous: false, preview: true })
    expect(select('2026-12-28T09:00Z', [sunday], [], [])).toMatchObject({ from: '2026-12-28', previous: false, teams: {} })
    expect(select('2026-12-14T09:00Z', [following])).toMatchObject({ to: following.date, preview: true })
  })

  it('uses the actual rescheduled date and never infers a bye from an incomplete schedule', () => {
    const moved = { ...following, date: '2026-12-15' }
    const week = select('2026-12-14T09:00Z', [sunday, moved], [sunday, game('2026-12-21'), game('2026-12-14', '11:00', 'verlegt')], [sunday, game('2026-12-21'), game('2026-11-31')], [sunday, game('2026-12-21')], [])
    expect(week.teams['/team-0']?.match.date).toBe(moved.date)
    expect(week.teams['/team-1']).toBeUndefined()
    expect(week.teams['/team-2']).toBeUndefined()
    expect(week.teams['/team-3']).toBeNull()
    expect(week.teams['/team-4']).toBeUndefined()
  })

  it.each(['00:00', '28:75', ''])('treats %s as date only and never assumes midnight', (time) => {
    const games = [sunday, game('2026-12-20', time)]
    expect(select('2026-12-18T12:00Z', games).previous).toBe(true)
    const week = select('2026-12-19T12:00Z', games)
    expect(week.to).toBe('2026-12-20')
    expect(week.teams['/team-0']?.match.time).toBeUndefined()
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
    vi.stubGlobal('getQuery', getQuery)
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
