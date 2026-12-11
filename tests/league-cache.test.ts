import type { LeagueMatch, LeagueTeamSnapshot } from '../shared/types/league'
import { describe, expect, it, vi } from 'vitest'
import { createLeagueTeamCache } from '../server/utils/league/teamCache'
import { hasOpenLeagueResultInRefreshWindow, isLeagueSnapshotStale, LEAGUE_CACHE_MAX_AGE_MS } from '../shared/constants/league'

const fetchedAt = '2026-12-13T10:00:00.000Z'
const open: LeagueMatch = { id: 'm1', date: '2026-12-13', time: '10:00', status: 'scheduled', home: 'A', away: 'B' }
const finished: LeagueMatch = { ...open, status: 'finished', result: '4,0:4,0' }
const next: LeagueMatch = { ...open, id: 'm2', date: '2027-01-10' }
const at = (iso: string) => Date.parse(iso)

function snapshot(matches: LeagueMatch[] = [open], stamp = fetchedAt): LeagueTeamSnapshot {
  return { fetchedAt: stamp, schemaVersion: 1, season: '2026/27', sourceUrl: 'https://svw-schach.liga.nu/', team: { name: 'A' }, players: [], matches }
}

describe('league cache freshness', () => {
  it('keeps six hours outside the refresh window and for finished matches', () => {
    const complete = snapshot([finished, next])
    expect(isLeagueSnapshotStale(complete, at(fetchedAt) + LEAGUE_CACHE_MAX_AGE_MS - 1)).toBe(false)
    expect(isLeagueSnapshotStale(complete, at(fetchedAt) + LEAGUE_CACHE_MAX_AGE_MS)).toBe(true)
    expect(isLeagueSnapshotStale(snapshot(), at('2026-12-13T11:59:59Z'))).toBe(false)
    expect(isLeagueSnapshotStale(snapshot(), at('2026-12-13T12:00:00Z'))).toBe(true)
    expect(isLeagueSnapshotStale(snapshot([], 'invalid'), at(fetchedAt))).toBe(true)
  })

  it('uses 30 minutes from the expected end, through the end of the following Berlin calendar day', () => {
    const afterKickoff = snapshot([open], '2026-12-13T11:50:00Z')
    expect(isLeagueSnapshotStale(afterKickoff, at('2026-12-13T12:19:59Z'))).toBe(false)
    expect(isLeagueSnapshotStale(afterKickoff, at('2026-12-13T12:20:00Z'))).toBe(true)
    const nextDay = snapshot([open], '2026-12-14T22:00:00Z')
    expect(isLeagueSnapshotStale(nextDay, at('2026-12-14T22:59:59Z'))).toBe(true)
    expect(isLeagueSnapshotStale(nextDay, at('2026-12-14T23:00:00Z'))).toBe(false)
  })

  it('uses the listed date and time for makeup games, with Berlin daylight saving', () => {
    const makeup = snapshot([{ ...open, date: '2026-07-14', time: '18:30' }])
    expect(hasOpenLeagueResultInRefreshWindow(makeup, at('2026-07-14T19:29:59Z'))).toBe(false)
    expect(hasOpenLeagueResultInRefreshWindow(makeup, at('2026-07-14T19:30:00Z'))).toBe(true)
    const evening = snapshot([{ ...open, date: '2026-07-14', time: '23:30' }])
    expect(hasOpenLeagueResultInRefreshWindow(evening, at('2026-07-14T23:59:59Z'))).toBe(false)
    expect(hasOpenLeagueResultInRefreshWindow(evening, at('2026-07-15T00:30:00Z'))).toBe(true)
  })
})

describe('league team cache on request', () => {
  it('does not refresh before expiry, displays the old result during a single refresh and then uses the new snapshot', async () => {
    let now = at('2026-12-13T11:59:59Z')
    const old = snapshot()
    const fresh = snapshot([finished, next], '2026-12-13T12:00:02Z')
    const tasks: Promise<void>[] = []
    const refresh = vi.fn(async () => fresh)
    const cache = createLeagueTeamCache(() => now)
    const store = { read: vi.fn(async () => ({ value: old })), write: vi.fn(async () => {}), defer: (task: Promise<void>) => tasks.push(task) }

    expect(await cache('a', store, refresh)).toBe(old)
    expect(refresh).not.toHaveBeenCalled()
    now += 1_000
    expect(await cache('a', store, refresh)).toBe(old)
    await Promise.all(tasks)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledWith('a', { value: fresh })
    now += 2_000
    // Simulate an edge still reading the previous KV value.
    expect(await cache('a', store, refresh)).toBe(fresh)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('keeps the previous data on failure and waits before trying again', async () => {
    let now = at('2026-12-13T12:10:00Z')
    const old = snapshot()
    const tasks: Promise<void>[] = []
    const refresh = vi.fn(async () => {
      throw new Error('upstream unavailable')
    })
    const cache = createLeagueTeamCache(() => now, vi.fn())
    let entry = { value: old }
    const store = { read: async () => entry, write: async (_key: string, value: typeof entry) => {
      entry = value
    }, defer: (task: Promise<void>) => tasks.push(task) }

    expect(await cache('a', store, refresh)).toBe(old)
    await Promise.all(tasks)
    now += 29 * 60 * 1000
    expect(await cache('a', store, refresh)).toBe(old)
    expect(refresh).toHaveBeenCalledTimes(1)
    now += 60 * 1000
    expect(await cache('a', store, refresh)).toBe(old)
    await Promise.all(tasks)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
