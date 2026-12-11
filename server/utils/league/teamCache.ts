import type { LeagueTeamSnapshot } from '../../../shared/types/league'
import { isLeagueSnapshotStale, LEAGUE_MATCHDAY_MAX_AGE_MS } from '../../../shared/constants/league'

export interface LeagueCacheEntry {
  value: LeagueTeamSnapshot
}

interface LeagueCacheAccess {
  read: (key: string) => Promise<LeagueCacheEntry | null>
  write: (key: string, entry: LeagueCacheEntry) => Promise<void>
  defer?: (promise: Promise<void>) => void
}

export function createLeagueTeamCache(now: () => number = Date.now, onError: (error: unknown) => void = console.warn) {
  // Share the in-flight marker within one Worker isolate. Stale reads never wait for another request's I/O.
  const refreshing = new Set<string>()
  const retryAfterFailure = new Map<string, number>()
  const recentWrites = new Map<string, { entry: LeagueCacheEntry, until: number }>()

  return async function readTeam(key: string, storage: LeagueCacheAccess, fetchTeam: () => Promise<LeagueTeamSnapshot>) {
    const persisted = await storage.read(key).catch((error: unknown) => {
      onError(error)
      return null
    })
    const recent = recentWrites.get(key)
    if (recent && recent.until <= now()) {
      recentWrites.delete(key)
    }
    const cached = recent && recent.until > now()
      && (!persisted?.value || recent.entry.value.fetchedAt >= persisted.value.fetchedAt)
      ? recent.entry
      : persisted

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
      const value = await fetchTeam()
      await save({ value })
      return value
    }

    if (isLeagueSnapshotStale(cached.value, now()) && (retryAfterFailure.get(key) ?? 0) <= now() && !refreshing.has(key)) {
      refreshing.add(key)
      const revalidation = (async () => {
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
      storage.defer?.(revalidation)
    }
    return cached.value
  }
}
