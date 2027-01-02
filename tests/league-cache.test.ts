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
  it('shares a cold fetch per team and releases a failed attempt', async () => {
    const cache = createLeagueTeamCache(() => at(fetchedAt))
    const store = { read: async () => null, write: vi.fn(async () => {}) }
    const fetch = vi.fn(async () => snapshot()).mockRejectedValueOnce(new Error('network'))
    const visit = () => cache('group', store, fetch)
    const failed = await Promise.allSettled([visit(), visit()])
    expect(failed.map(result => result.status)).toEqual(['rejected', 'rejected'])
    expect(fetch).toHaveBeenCalledOnce()
    expect(await Promise.all([visit(), visit()])).toEqual([snapshot(), snapshot()])
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(store.write).toHaveBeenCalledOnce()
  })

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

  it('joins the regular refresh for the pulse without changing detail SWR or adding another fetch', async () => {
    const now = at('2026-12-14T08:00:00Z')
    const old = snapshot()
    const fresh = snapshot([finished], new Date(now).toISOString())
    const update = Promise.withResolvers<LeagueTeamSnapshot>()
    const refresh = vi.fn(() => update.promise)
    const cache = createLeagueTeamCache(() => now)
    const store = { read: async () => ({ value: old }), write: vi.fn(async () => {}) }
    expect(await cache('a', store, refresh)).toBe(old)
    const pulse = cache('a', store, refresh, { waitForRefresh: true })
    update.resolve(fresh)
    expect(await pulse).toBe(fresh)
    expect(await cache('a', store, refresh, { waitForRefresh: true })).toBe(fresh)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledTimes(1)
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

describe('legacy standings migration on team details', () => {
  const old = snapshot([finished])
  const options = { includeStandings: true }
  const updated = {
    ...snapshot([finished], '2026-12-13T10:30:00.000Z'),
    standings: [
      { rank: '1', teamName: 'A', played: '1', matchPoints: '1', boardPoints: '4,0' },
      { rank: '2', teamName: 'B', played: '1', matchPoints: '1', boardPoints: '4,0' },
    ],
  }

  it('preserves a fresh older snapshot for Club Pulse, then upgrades it once for simultaneous team visits', async () => {
    const cache = createLeagueTeamCache(() => at(updated.fetchedAt))
    let finish!: (value: LeagueTeamSnapshot) => void
    const task = new Promise<LeagueTeamSnapshot>((resolve) => {
      finish = resolve
    })
    const fetch = vi.fn(() => task)
    const storage = { read: vi.fn(async () => ({ value: old })), write: vi.fn(async () => {}) }
    expect(await cache('group', storage, fetch)).toBe(old)
    expect(fetch).not.toHaveBeenCalled()
    const first = cache('group', storage, fetch, options)
    const second = cache('group', storage, fetch, options)
    expect(await cache('group', storage, fetch)).toBe(old)
    expect(fetch).toHaveBeenCalledOnce()
    finish(updated)
    expect(await Promise.all([first, second])).toEqual([updated, updated])
    // A propagating KV read still returns the pre-feature value.
    expect(await cache('group', storage, fetch, options)).toBe(updated)
    expect(storage.write).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('records a checked but unsupported table across isolates without a fetch loop', async () => {
    const cache = () => createLeagueTeamCache(() => at(updated.fetchedAt))
    const checked = { ...updated, standings: null }
    const fetch = vi.fn(async () => checked)
    let persisted = { value: old }
    const storage = {
      read: async () => persisted,
      write: async (_key: string, entry: typeof persisted) => {
        persisted = JSON.parse(JSON.stringify(entry))
      },
    }
    expect(await cache()('group', storage, fetch, options)).toEqual(checked)
    expect(await cache()('group', storage, fetch, options)).toEqual(checked)
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('keeps games and the roster on failure, backs off and allows a later upgrade', async () => {
    let now = at(updated.fetchedAt)
    const cache = createLeagueTeamCache(() => now, vi.fn())
    const legacy = { ...old, players: [{ name: 'Test', board: '1', role: 'starter' as const }] }
    const storage = { read: async () => ({ value: legacy }), write: vi.fn(async () => {}) }
    const fetch = vi.fn(async () => updated).mockRejectedValueOnce(new Error('Unavailable'))
    expect(await cache('group', storage, fetch, options)).toBe(legacy)
    now += 29 * 60_000
    expect(await cache('group', storage, fetch, options)).toBe(legacy)
    expect(storage.write).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledOnce()
    now += 60_000
    expect(await cache('group', storage, fetch, options)).toBe(updated)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('keeps normal stale-while-revalidate behavior once a table was checked', async () => {
    const now = at(updated.fetchedAt) + LEAGUE_CACHE_MAX_AGE_MS
    const cache = createLeagueTeamCache(() => now)
    const tasks: Promise<void>[] = []
    const storage = { read: async () => ({ value: updated }), write: vi.fn(async () => {}), defer: (task: Promise<void>) => tasks.push(task) }
    const fresh = { ...updated, fetchedAt: new Date(now).toISOString() }
    const fetch = vi.fn(async () => fresh)
    expect(await cache('group', storage, fetch, options)).toBe(updated)
    expect(tasks).toHaveLength(1)
    await Promise.all(tasks)
    expect(await cache('group', storage, fetch, options)).toBe(fresh)
    expect(fetch).toHaveBeenCalledOnce()
  })
})
