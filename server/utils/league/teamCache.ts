import type { LeagueTeamSnapshot } from '../../../shared/types/league'
import { isLeagueSnapshotStale, LEAGUE_MATCHDAY_MAX_AGE_MS } from '../../../shared/constants/league'

export interface LeagueCacheOptions {
  includeStandings?: boolean
  waitForRefresh?: boolean
}

export interface LeagueCacheEntry {
  value: LeagueTeamSnapshot
}

interface LeagueCacheAccess {
  read: (key: string) => Promise<LeagueCacheEntry | null>
  write: (key: string, entry: LeagueCacheEntry) => Promise<void>
  defer?: (promise: Promise<void>) => void
}

export function createLeagueTeamCache(now: () => number = Date.now, onError: (error: unknown) => void = console.warn) {
  const misses = new Map<string, Promise<LeagueTeamSnapshot>>()
  const refreshing = new Map<string, Promise<void>>()
  const retryAfterFailure = new Map<string, number>()
  const recentWrites = new Map<string, { entry: LeagueCacheEntry, until: number }>()

  async function peek(key: string, storage: Pick<LeagueCacheAccess, 'read'>) {
    const persisted = await storage.read(key).catch((error: unknown) => {
      onError(error)
      return null
    })
    const recent = recentWrites.get(key)
    if (recent && recent.until <= now()) {
      recentWrites.delete(key)
    }
    return recent && recent.until > now()
      && (!persisted?.value || recent.entry.value.fetchedAt >= persisted.value.fetchedAt)
      ? recent.entry
      : persisted
  }

  async function readTeam(
    key: string,
    storage: LeagueCacheAccess,
    fetchTeam: () => Promise<LeagueTeamSnapshot>,
    options: LeagueCacheOptions = {},
  ) {
    const cached = await peek(key, storage)

    async function save(entry: LeagueCacheEntry) {
      // Keep the new value available to this isolate while the KV write propagates.
      recentWrites.set(key, { entry, until: now() + 60_000 })
      try {
        await storage.write(key, entry)
      }
      catch (error) {
        onError(error)
      }
    }

    if (!cached?.value) {
      // A cold landing page and a team detail may arrive before either read has populated KV.
      let pending = misses.get(key)
      if (!pending) {
        pending = fetchTeam().then(async (value) => {
          await save({ value })
          return value
        }).finally(() => misses.delete(key))
        misses.set(key, pending)
      }
      return pending
    }

    // Missing means this snapshot predates standings. A checked group without a usable table stores null.
    const upgrade = options.includeStandings && cached.value.standings === undefined
    // The pulse needs the refreshed schedule for week selection. Join the
    // existing refresh without changing its trigger or normal detail SWR.
    const wait = upgrade || options.waitForRefresh
    let revalidation = refreshing.get(key)
    if ((upgrade || isLeagueSnapshotStale(cached.value, now())) && (retryAfterFailure.get(key) ?? 0) <= now() && !revalidation) {
      revalidation = (async () => {
        try {
          const value = await fetchTeam()
          await save({ value })
          retryAfterFailure.delete(key)
        }
        catch (error) {
          onError(error)
          // Never write an old snapshot back over a result fetched by another isolate.
          retryAfterFailure.set(key, now() + LEAGUE_MATCHDAY_MAX_AGE_MS)
        }
        finally {
          refreshing.delete(key)
        }
      })()
      refreshing.set(key, revalidation)
      if (!wait) {
        storage.defer?.(revalidation)
      }
    }
    if (wait && revalidation) {
      await revalidation
      return recentWrites.get(key)?.entry.value ?? cached.value
    }
    return cached.value
  }

  return Object.assign(readTeam, { peek })
}
