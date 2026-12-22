import type { RequestEvent } from 'nuxt/server'
import type { LeaguePosition, LeagueSource, LeagueTeamSnapshot } from '../../../shared/types/league'
import type { LeagueCacheEntry, LeagueCacheOptions } from './teamCache'
import { currentLeagueSeason, isLeagueSnapshotStale, LEAGUE_MATCHDAY_MAX_AGE_MS, leaguePosition } from '../../../shared/constants/league'
import { parseNuLigaGroupPage, parseNuLigaTeamPage, verifyNuLigaClub } from './parseNuLiga'
import { leagueSourceSchema, leagueTeamSnapshotSchema } from './schemas'
import { createLeagueTeamCache } from './teamCache'

const USER_AGENT = 'schachfreunde-biberach.de/1.0 (+https://schachfreunde-biberach.de/impressum)'
const MAX_HTML_BYTES = 1_000_000

export async function fetchNuLigaHtml(url: string) {
  const response = await fetch(url, {
    headers: {
      'accept': 'text/html,application/xhtml+xml',
      'user-agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(8_000),
  })

  if (!response.ok) {
    throw new Error(`nuLiga responded with ${response.status} for ${url}`)
  }

  const contentLength = Number(response.headers.get('content-length') || 0)
  if (contentLength > MAX_HTML_BYTES) {
    throw new Error(`nuLiga response exceeds ${MAX_HTML_BYTES} bytes`)
  }

  const html = await response.text()
  if (new TextEncoder().encode(html).byteLength > MAX_HTML_BYTES) {
    throw new Error(`nuLiga response exceeds ${MAX_HTML_BYTES} bytes`)
  }

  return html
}

export async function fetchNuLigaTeam(sourceInput: LeagueSource) {
  const source = leagueSourceSchema.parse(sourceInput)
  const groupHtml = await fetchNuLigaHtml(source.groupUrl)
  const group = parseNuLigaGroupPage(groupHtml, source)
  const teamHtml = await fetchNuLigaHtml(group.teamUrl)
  if (!verifyNuLigaClub(teamHtml, '11740')) {
    throw new Error('Unexpected club in nuLiga team portrait')
  }

  return leagueTeamSnapshotSchema.parse({ ...parseNuLigaTeamPage(teamHtml, source, group), standings: group.standings ?? null })
}

function sourceCacheKey(source: LeagueSource) {
  let hash = 2_166_136_261
  const value = `${source.provider}|${source.season}|${source.groupUrl}|${source.teamName}`
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16_777_619)
  }
  // Keep Nitro's previous key so existing season snapshots remain available.
  return `nitro/functions:nuliga-team:${Math.abs(hash >>> 0).toString(36)}.json`
}

// Reject corrupt or mismatched KV entries before either the detail SWR or
// the directory can serve them. A normal refresh can then repair the key.
function validatedEntry(entry: LeagueCacheEntry | null, source: LeagueSource, now: number) {
  const value = leagueTeamSnapshotSchema.safeParse(entry?.value).data
  if (!value || value.season !== source.season || value.team.name !== source.teamName
    || Date.parse(value.fetchedAt) > now) {
    return null
  }
  const portrait = new URL(value.sourceUrl)
  const group = new URL(source.groupUrl)
  if (portrait.origin !== group.origin || (portrait.searchParams.has('group') && portrait.searchParams.get('group') !== group.searchParams.get('group'))) {
    return null
  }
  return { value }
}

const readTeam = createLeagueTeamCache()

// Share a refresh with team details and
// Club Pulse, even on a direct visit with a cold or stale team cache.
const scheduleReads = new Map<string, Promise<LeagueTeamSnapshot | undefined>>()

async function refreshScheduleTeam(event: RequestEvent, source: LeagueSource, key: string) {
  let pending = scheduleReads.get(key)
  if (!pending) {
    pending = (async () => {
      const cache = useStorage('cache')
      // Bound failed cold misses across visits too. KV is eventually
      // consistent, so this is a cooldown, not a distributed lock.
      const retryKey = `schedule-retry:${key}`
      if ((await cache.getItem<number>(retryKey) ?? 0) > Date.now()) {
        return
      }
      await cache.setItem(retryKey, Date.now() + LEAGUE_MATCHDAY_MAX_AGE_MS, { ttl: LEAGUE_MATCHDAY_MAX_AGE_MS / 1000 })
      return getCachedLeagueTeam(event, source, { waitForRefresh: true })
    })().catch((error: unknown) => {
      console.warn('[schedule refresh]', error)
      return undefined
    }).finally(() => scheduleReads.delete(key))
    scheduleReads.set(key, pending)
  }
  if (!('waitUntil' in event) || typeof event.waitUntil !== 'function') {
    return pending
  }
  // A slow provider may warm the next visit without holding up the other teams.
  event.waitUntil(pending)
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(resolve, 3000, undefined)
  })
  return Promise.race([pending, timeout]).finally(() => clearTimeout(timer))
}

// Callers without a request event only inspect the cache.
export async function readLeaguePositions(
  sources: Record<string, LeagueSource>,
  now = Date.now(),
  onSnapshot?: (path: string, snapshot: LeagueTeamSnapshot, historyOnly: boolean) => void,
  scheduleEvent?: RequestEvent,
) {
  const cache = useStorage('cache')
  const season = currentLeagueSeason(now)
  const positions: Record<string, LeaguePosition> = {}
  await Promise.all(Object.entries(sources).map(async ([path, source]) => {
    if (source.season !== season) {
      return
    }
    const key = sourceCacheKey(source)
    const entry = await readTeam.peek(key, { read: async key => validatedEntry(await cache.getItem<LeagueCacheEntry>(key), source, now) })
    const saved = entry?.value
    const updated = scheduleEvent && (!saved || isLeagueSnapshotStale(saved, now))
      ? await refreshScheduleTeam(scheduleEvent, source, key)
      : undefined
    const checkedAt = scheduleEvent ? Date.now() : now
    const snapshot = validatedEntry(updated ? { value: updated } : entry, source, checkedAt)?.value
    if (!snapshot) {
      return
    }
    // A rank can expire overnight while Sunday's recorded scores remain useful.
    const stale = isLeagueSnapshotStale(snapshot, checkedAt)
    onSnapshot?.(path, snapshot, stale)
    if (stale) {
      return
    }
    const position = leaguePosition(snapshot)
    if (position) {
      positions[path] = position
    }
  }))
  return positions
}

export function getCachedLeagueTeam(event: RequestEvent, source: LeagueSource, options?: LeagueCacheOptions) {
  const cache = useStorage('cache')
  return readTeam(sourceCacheKey(source), {
    read: async key => validatedEntry(await cache.getItem<LeagueCacheEntry>(key), source, Date.now()),
    write: (key, entry) => cache.setItem(key, entry),
    defer: (promise) => {
      if ('waitUntil' in event && typeof event.waitUntil === 'function') {
        event.waitUntil(promise)
      }
    },
  }, () => fetchNuLigaTeam(source), options)
}
