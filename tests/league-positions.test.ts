import type { LeagueMatch, LeagueSource, LeagueTeamSnapshot } from '../shared/types/league'
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatLeaguePosition, formatLeagueProgress, formatLeagueRecordHeading } from '../app/utils/league'
import { clubSchedule } from '../server/utils/clubPulse'
import { fetchNuLigaTeam, getCachedLeagueTeam, readLeaguePositions } from '../server/utils/league/fetchNuLiga'
import { createLeagueTeamCache } from '../server/utils/league/teamCache'
import { currentLeagueSeason, LEAGUE_CACHE_MAX_AGE_MS, leaguePosition } from '../shared/constants/league'
import { seasonSummary } from '../shared/utils/seasonSummary'

const fetchedAt = '2026-12-12T12:05:00.000Z'
const now = Date.parse(fetchedAt)
const base = 'https://svw-schach.liga.nu/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa'
const adult: LeagueSource = {
  season: '2026/27',
  teamName: 'SF HN-Biberach 1',
  provider: 'nuliga',
  groupUrl: `${base}/groupPage?championship=W%C3%9C+26%2F27&group=5863`,
}
const youth = { ...adult, groupUrl: `${base}/groupPage?championship=W%C3%9C+Jugend+26%2F27&group=5946` }
const first = { rank: '1', teamName: 'Gast', played: '3', matchPoints: '4', boardPoints: '12,0' }
const own = { ...first, rank: '2.', teamName: adult.teamName }
const snapshot: LeagueTeamSnapshot = {
  schemaVersion: 1,
  fetchedAt,
  season: adult.season,
  sourceUrl: `${base}/teamPortrait?teamtable=101&group=5863`,
  team: { name: adult.teamName },
  standings: [first, own],
  matches: [],
  players: [{ name: 'Not in the response', board: '1', role: 'starter' }],
}

describe('team positions', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each([
    ['timeout', () => Promise.reject(new DOMException('Timed out', 'TimeoutError'))],
    ['HTTP', () => new Response(null, { status: 503 })],
    ['invalid HTML', () => new Response('<p>Wartung</p>')],
    ['oversize', () => new Response('', { headers: { 'Content-Length': '1000001' } })],
  ] as const)('does not turn provider failure (%s) into an empty team', async (_, respond) => {
    vi.stubGlobal('fetch', respond)
    await expect(fetchNuLigaTeam(adult)).rejects.toThrow()
  })

  it('never serves another season from corrupt KV on the detail page, even on provider failure', async () => {
    vi.useFakeTimers({ now })
    vi.stubGlobal('useStorage', () => ({ getItem: async () => ({ value: { ...snapshot, season: '2025/26' } }) }))
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }))
    await expect(getCachedLeagueTeam({} as Parameters<typeof getCachedLeagueTeam>[0], adult)).rejects.toThrow('503')
  })

  it('uses the same confirmed season count on overview and detail, including past seasons', () => {
    const matches: LeagueMatch[] = ['A', 'B', 'C'].map((away, index) => ({
      id: away,
      date: `2025-10-0${index + 1}`,
      status: 'finished',
      result: index === 0 ? '4:4' : '5:3',
      home: own.teamName,
      away,
    }))
    const archived = { ...snapshot, season: '2025/26', matches, standings: [first, { ...own, matchPoints: '5' }] }
    expect(formatLeagueProgress(seasonSummary(archived, '2026-12-12')!)).toBe('3 Spiele gespielt')
    expect(formatLeagueProgress(seasonSummary({ ...archived, completeSchedule: true }, '2026-12-12')!)).toBe('3 von 3 Spielen')
    expect(formatLeagueProgress({ played: 1, recent: [], matchPoints: '2' })).toBe('1 Spiel gespielt')
  })

  it('introduces the record only when it is available and keeps the standalone count on detail pages', () => {
    const summary = { played: 3, recent: [], matchPoints: '3', record: { wins: 1, draws: 1, losses: 1 } }
    expect(formatLeagueRecordHeading({ ...summary, totalGames: 9 })).toBe('Nach 3 von 9 Spielen')
    expect(formatLeagueProgress({ ...summary, totalGames: 9 })).toBe('3 von 9 Spielen')
    expect(formatLeagueRecordHeading(summary)).toBe('Nach 3 Spielen')
    expect(formatLeagueRecordHeading({ played: 1, recent: [], matchPoints: '2', record: { wins: 1, draws: 0, losses: 0 } })).toBe('Nach einem Spiel')
    expect(formatLeagueRecordHeading({ ...summary, record: undefined })).toBe('3 Spiele gespielt')
    expect(formatLeagueRecordHeading({ played: 0, totalGames: 9, recent: [], matchPoints: '0' })).toBe('0 von 9 Spielen')
  })

  it('uses the reported rank, not the row index, including tied places', () => {
    expect(formatLeaguePosition(leaguePosition(snapshot)!)).toBe('Platz 2 von 2')
    const tied = { ...snapshot, standings: [first, { ...own, rank: '1' }] }
    expect(formatLeaguePosition(leaguePosition(tied)!)).toBe('Platz 1 von 2')
  })

  it('does not guess a position for an empty, ambiguous or incomplete group', () => {
    const cases = [
      undefined,
      [own],
      [own, own],
      [first, { ...first, teamName: 'B' }],
      [first, { ...own, rank: '3' }],
      [first, own].map(row => ({ ...row, played: '0' })),
    ]
    for (const standings of cases) {
      expect(leaguePosition({ ...snapshot, standings })).toBeUndefined()
    }
  })

  it('uses the official total and the last five scores in playing order, from the team perspective', () => {
    const game = { date: '2026-12-10', status: 'finished', home: own.teamName, away: 'Gast', result: '3,5:4,5' } as const
    const matches: LeagueMatch[] = [
      { ...game, id: '6', time: '14:00' },
      { ...game, id: '5', time: '10:00', result: '4:4' },
      { ...game, id: '1', date: '2026-09-10' },
      { ...game, id: '2', date: '2026-10-10', home: 'Gast', away: own.teamName },
      { ...game, id: '3', date: '2026-10-17', result: '4.5 : 3.5' },
      { ...game, id: '4', date: '2026-11-10' },
      { ...game, id: 'other', home: 'SF HN-Biberach 10' },
      { ...game, id: 'old', date: '2026-06-30' },
      { ...game, id: 'invalid', date: '2026-09-31' },
      { ...game, id: 'cancelled', result: 'abgesagt' },
      { ...game, id: 'future', date: '2026-12-13' },
      { ...game, id: 'pending', status: 'scheduled', result: undefined },
    ]
    const standings = [first, { ...own, played: '6', matchPoints: '5' }]
    expect(seasonSummary({ ...snapshot, standings, matches }, '2026-12-12')).toEqual({
      played: 6,
      matchPoints: '5',
      record: { wins: 2, draws: 1, losses: 3 },
      recent: ['win', 'win', 'loss', 'draw', 'loss'],
    })
  })

  it('retains both zero categories when every game is a win', () => {
    const matches: LeagueMatch[] = [
      { id: '1', date: '2026-09-27', status: 'finished', home: 'Gast A', away: own.teamName, result: '2,5:5,5' },
      { id: '2', date: '2026-10-11', status: 'finished', home: own.teamName, away: 'Gast B', result: '4,5:3,5' },
    ]
    const standings = [first, { ...own, played: '2', matchPoints: '4' }]
    expect(seasonSummary({ ...snapshot, standings, matches }, '2026-10-12')?.record)
      .toEqual({ wins: 2, draws: 0, losses: 0 })
  })

  it('keeps official points without inventing a streak for partial or ambiguous results', () => {
    const match = { id: '1', date: '2026-11-10', status: 'finished', home: own.teamName, away: 'Gast', result: '4:4' } as const
    const standings = [first, { ...own, played: '2', matchPoints: '0' }]
    for (const matches of [
      [match],
      [match, match],
      [match, { ...match, id: '2', result: '4:4 offen' }],
      [match, { ...match, id: '2', away: own.teamName }],
    ]) {
      expect(seasonSummary({ ...snapshot, standings, matches }, '2026-12-12')).toEqual({ played: 2, matchPoints: '0', recent: [] })
    }
    expect(seasonSummary({ ...snapshot, standings: null }, '2026-12-12')).toBeUndefined()
  })

  it('omits uncertain season records without losing the official games played', () => {
    const match = { id: '1', date: '2026-11-10', status: 'finished', home: own.teamName, away: 'Gast', result: '6:2' } as const
    const standings = [first, { ...own, played: '1', matchPoints: '2' }]
    for (const game of [
      { ...match, away: 'spielfrei' },
      { ...match, date: '2027-07-01' },
      { ...match, result: 'abgesagt' },
      { ...match, result: 'verlegt' },
      { ...match, result: 'verschoben' },
      { ...match, result: '2:6' },
    ]) {
      const summary = seasonSummary({ ...snapshot, standings, matches: [game] }, '2027-07-02')
      expect(summary?.played).toBe(1)
      expect(summary?.record).toBeUndefined()
    }
    const duplicate = { ...snapshot, standings: [first, { ...own, played: '2', matchPoints: '4' }], matches: [match, { ...match, id: '2' }] }
    expect(seasonSummary(duplicate, '2026-11-12')?.record).toBeUndefined()
    const unplayed = { ...snapshot, standings: [first, { ...own, played: '0', matchPoints: '0' }] }
    expect(seasonSummary(unplayed, '2026-11-12')?.record).toBeUndefined()
  })

  it('serves form only for fresh positions from the same directory cache read', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    const getItem = vi.fn(async () => ({ value: snapshot }))
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('useStorage', () => ({ getItem }))
    vi.stubGlobal('defineCachedFunction', (fn: unknown) => fn)
    const { directoryPreview } = await import('../server/utils/league/scheduleSeasons')
    const sources = { adult: { ...adult, title: 'Adult' } }
    const preview = await directoryPreview(sources)
    expect(preview.positions.adult?.summary).toEqual({ played: 3, matchPoints: '4', recent: [] })
    expect(JSON.stringify(preview)).not.toContain('Not in the response')
    expect(getItem).toHaveBeenCalledTimes(1)
    vi.setSystemTime(now + LEAGUE_CACHE_MAX_AGE_MS)
    expect((await directoryPreview(sources)).positions).toEqual({})
    expect(fetch).not.toHaveBeenCalled()
  })

  it('loads form on a direct directory visit and shares cold and expired reads with the schedule', async () => {
    vi.useFakeTimers({ now })
    const source = { ...adult, groupUrl: adult.groupUrl.replace('5863', '4211'), title: 'Adult' }
    const group = `<h1>Württemberg 2026/27</h1><table>
      <tr><th>Rang</th><th>Mannschaft</th><th>Sp</th><th>MP</th><th>BP</th></tr>
      <tr><td>1</td><td><a title="Mannschaftsportrait" href="${base}/teamPortrait?teamtable=101&amp;group=4211">${adult.teamName}</a></td><td>1</td><td>2</td><td>4,5</td></tr>
      <tr><td>2</td><td>Gast</td><td>1</td><td>0</td><td>3,5</td></tr></table>`
    const team = (await readFile('tests/fixtures/nuliga-team.html', 'utf8')).replace('28.09.2025', '06.12.2026').replace('19.10.2025', '20.12.2026')
    const cache = new Map<string, unknown>()
    vi.stubGlobal('useStorage', () => ({
      getItem: async (key: string) => cache.get(key) ?? null,
      setItem: async (key: string, value: unknown) => cache.set(key, value),
    }))
    vi.stubGlobal('defineCachedFunction', (fn: unknown) => fn)
    const fetch = vi.fn(async (url: string) => new Response(url === source.groupUrl ? group : team))
    vi.stubGlobal('fetch', fetch)
    const event = { waitUntil: vi.fn() } as unknown as NonNullable<Parameters<typeof readLeaguePositions>[3]>
    const { directoryPreview, currentSchedule } = await import('../server/utils/league/scheduleSeasons')
    const sources = { '/mannschaften/mannschaft-1': source }
    const load = () => directoryPreview(sources, event)
    for (const reads of [2, 4]) {
      const [directory, full] = await Promise.all([load(), currentSchedule(event, sources)])
      expect(full).toMatchObject(directory)
      expect(full.schedule.incomplete).toBe(false)
      expect(full.cacheSeconds).toBe(120)
      expect(directory.positions['/mannschaften/mannschaft-1']?.summary).toEqual({ played: 1, matchPoints: '2', recent: ['win'], record: { wins: 1, draws: 0, losses: 0 } })
      expect(directory.games.some(game => game.result)).toBe(true)
      expect(await load()).toEqual(directory)
      expect(fetch).toHaveBeenCalledTimes(reads)
      vi.advanceTimersByTime(LEAGUE_CACHE_MAX_AGE_MS)
    }
  })

  it('does not cache the combined response past a source expiry or Berlin midnight', async () => {
    vi.useFakeTimers({ now })
    const sources = { adult: { ...adult, title: 'Adult' } }
    let value = snapshot
    vi.stubGlobal('useStorage', () => ({ getItem: async () => ({ value }) }))
    const { currentSchedule } = await import('../server/utils/league/scheduleSeasons')
    const load = () => currentSchedule(undefined, sources)
    expect((await load()).cacheSeconds).toBe(120)
    vi.setSystemTime(now + LEAGUE_CACHE_MAX_AGE_MS - 60_000)
    expect((await load()).cacheSeconds).toBe(0)
    value = { ...snapshot, fetchedAt: '2026-12-12T22:59:00Z' }
    vi.setSystemTime(Date.parse(value.fetchedAt))
    expect((await load()).cacheSeconds).toBe(0)
  })

  it('switches league seasons at local midnight on July 1 in Berlin', () => {
    expect(currentLeagueSeason(Date.parse('2027-06-30T21:59:59Z'))).toBe('2026/27')
    expect(currentLeagueSeason(Date.parse('2027-06-30T22:00:00Z'))).toBe('2027/28')
  })

  it('reads only the existing group-specific keys and exposes no portrait, player or fixture data', async () => {
    const junior = { ...snapshot, sourceUrl: snapshot.sourceUrl.replace('5863', '5946'), standings: [{ ...own, rank: '1' }, first] }
    const getItem = vi.fn(async (key: string) => ({ value: key.endsWith(':1tu5f7d.json') ? snapshot : junior }))
    vi.stubGlobal('useStorage', () => ({ getItem }))
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await readLeaguePositions({ adult, youth }, now)).toEqual({
      adult: { rank: 2, total: 2, season: adult.season, fetchedAt },
      youth: { rank: 1, total: 2, season: youth.season, fetchedAt },
    })
    expect(getItem.mock.calls.flat()).toEqual(['nitro/functions:nuliga-team:1tu5f7d.json', 'nitro/functions:nuliga-team:1e6uo9f.json'])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps verified Sunday scores in the directory on Monday without reviving stale ranks, fixtures or byes', async () => {
    const monday = Date.parse('2026-12-14T07:07:00Z')
    const result = { id: 'sun', date: '2026-12-13', home: 'Gast', away: adult.teamName, status: 'finished' as const, result: '6,0:2,0' }
    const saved = {
      ...snapshot,
      fetchedAt: '2026-12-13T16:00:00Z',
      matches: [
        result,
        { ...result, id: 'open', status: 'scheduled', result: undefined },
        { ...result, id: 'moved', result: 'verlegt' },
        { ...result, id: 'unverified', date: '2026-12-14' },
        { ...result, id: 'upcoming', date: '2026-12-15', status: 'scheduled', result: undefined },
      ],
    }
    const getItem = vi.fn(async () => ({ value: saved }))
    const fetch = vi.fn()
    vi.stubGlobal('useStorage', () => ({ getItem }))
    vi.stubGlobal('fetch', fetch)
    const teams: Parameters<typeof clubSchedule>[0] = []
    const positions = await readLeaguePositions({ adult, youth }, monday, (path, snapshot, historyOnly) => {
      teams.push({ path, snapshot, historyOnly, title: path })
    })
    expect(positions).toEqual({})
    expect(teams.map(team => team.path)).toEqual(['adult'])
    expect(clubSchedule(teams, '2026-12-14', monday, 2).weeks()).toMatchObject({
      start: '2026-12-07',
      current: '2026-12-14',
      weeks: [
        { partial: true, fixtures: [{ date: result.date, result: result.result }] },
        { partial: true, fixtures: [] },
      ],
    })
    const home = { path: 'adult', title: 'Adult', snapshot: teams[0]!.snapshot }
    expect(clubSchedule([home], '2026-12-14', monday, 1).selected().fixtures).toEqual([])
    expect(getItem).toHaveBeenCalledTimes(2)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('can read the same recent write before KV propagation without triggering a refresh', async () => {
    const cache = createLeagueTeamCache(() => now)
    const store = { read: vi.fn(async () => null), write: vi.fn(async () => {}) }
    const fetch = vi.fn(async () => snapshot)
    expect(await cache.peek('key', store)).toBeNull()
    await cache('key', store, fetch)
    expect((await cache.peek('key', store))?.value).toBe(snapshot)
    expect(fetch).toHaveBeenCalledOnce()
    expect(store.write).toHaveBeenCalledOnce()
  })

  it('drops missing, old, future, invalid and mismatched values without fetching, writing or revalidating', async () => {
    const getItem = vi.fn()
    const setItem = vi.fn()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('useStorage', () => ({ getItem, setItem }))
    expect(await readLeaguePositions({ adult: { ...adult, season: '2025/26' } }, now)).toEqual({})
    expect(getItem).not.toHaveBeenCalled()
    const cases = [
      null,
      {},
      { ...snapshot, standings: undefined },
      { ...snapshot, season: '2025/26' },
      { ...snapshot, team: { name: 'B' } },
      { ...snapshot, sourceUrl: snapshot.sourceUrl.replace('5863', '5946') },
      { ...snapshot, fetchedAt: new Date(now - LEAGUE_CACHE_MAX_AGE_MS).toISOString() },
      { ...snapshot, fetchedAt: new Date(now + 1000).toISOString() },
      {
        ...snapshot,
        fetchedAt: new Date(now - 30 * 60_000).toISOString(),
        matches: [{ id: 'game', date: '2026-12-12', time: '10:00', status: 'scheduled', home: 'A', away: 'B' }],
      },
    ]
    for (const value of cases) {
      getItem.mockResolvedValueOnce(value && { value })
      expect(await readLeaguePositions({ adult }, now)).toEqual({})
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    getItem.mockResolvedValueOnce({ value: snapshot }).mockRejectedValueOnce(new Error('KV unavailable'))
    expect(Object.keys(await readLeaguePositions({ adult, youth }, now))).toEqual(['adult'])
    expect(fetch).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
  })

  it('refreshes stale schedule sources once, holds off cold failures and never promotes an old rank', async () => {
    const monday = Date.parse('2026-12-14T17:00:00Z')
    vi.useFakeTimers({ now: monday })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const group = (await readFile('tests/fixtures/nuliga-group.html', 'utf8')).replaceAll('4211', '5863')
    const portrait = (await readFile('tests/fixtures/nuliga-team.html', 'utf8'))
      .replace('28.09.2025', '13.12.2026')
      .replace('19.10.2025', '10.01.2027')
    const store = new Map<string, unknown>()
    const key = 'nitro/functions:nuliga-team:1tu5f7d.json'
    store.set(key, { value: snapshot })
    const setItem = vi.fn(async (key: string, value: unknown) => {
      store.set(key, value)
    })
    vi.stubGlobal('useStorage', () => ({ getItem: async (key: string) => store.get(key) ?? null, setItem }))
    const fetch = vi.fn(async (url: string) => url === youth.groupUrl
      ? new Response(null, { status: 503 })
      : new Response(url === adult.groupUrl ? group : portrait))
    vi.stubGlobal('fetch', fetch)
    const event = { waitUntil: vi.fn() } as unknown as NonNullable<Parameters<typeof readLeaguePositions>[3]>
    vi.stubGlobal('defineCachedFunction', (fn: unknown) => fn)
    const { currentSchedule } = await import('../server/utils/league/scheduleSeasons')
    async function load() {
      const { positions, schedule, cacheSeconds } = await currentSchedule(event, {
        adult: { ...adult, title: 'Adult' },
        youth: { ...youth, title: 'Youth' },
      })
      expect(positions).toEqual({})
      expect(cacheSeconds).toBe(schedule.incomplete ? 0 : 120)
      return schedule
    }
    const [a, b] = await Promise.all([load(), load()])
    expect(a).toEqual(b)
    expect(a).toMatchObject({ incomplete: true, unavailableTeams: ['youth'] })
    expect(a.weeks.at(-1)).toMatchObject({ from: '2027-01-04', partial: true, fixtures: [{ path: 'adult', date: '2027-01-10' }] })
    expect(a.weeks.find(week => week.from === a.current)?.idle).toEqual(['adult'])
    expect(JSON.stringify(a)).not.toContain('Mustermann')
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(setItem).toHaveBeenCalledWith(`schedule-retry:${key}`, monday + 1800000, { ttl: 1800 })
    await load()
    expect(fetch).toHaveBeenCalledTimes(3)
    vi.advanceTimersByTime(1800000)
    await load()
    expect(fetch).toHaveBeenCalledTimes(4)
    expect(fetch).toHaveBeenLastCalledWith(youth.groupUrl, expect.anything())

    // A history-only fallback cannot supply the upcoming youth fixtures.
    const junior = { ...snapshot, standings: undefined, sourceUrl: snapshot.sourceUrl.replace('5863', '5946') }
    store.set('nitro/functions:nuliga-team:1e6uo9f.json', { value: junior })
    expect(await load()).toMatchObject({ incomplete: true, unavailableTeams: ['youth'], staleTeams: ['youth'] })

    // A fresh but empty youth schedule is valid, even with partial weeks.
    store.set('nitro/functions:nuliga-team:1e6uo9f.json', { value: { ...junior, fetchedAt: new Date().toISOString() } })
    const recovered = await load()
    expect(recovered).toMatchObject({ incomplete: false, unavailableTeams: [] })
    expect(recovered.weeks.some(week => week.partial)).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(4)
  })
})
