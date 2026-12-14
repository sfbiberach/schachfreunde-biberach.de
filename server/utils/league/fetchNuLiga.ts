import type { RequestEvent } from 'nuxt/server'
import type { LeaguePosition, LeagueSource } from '../../../shared/types/league'
import type { LeagueCacheEntry, LeagueCacheOptions } from './teamCache'
import { currentLeagueSeason, isLeagueSnapshotStale, leaguePosition } from '../../../shared/constants/league'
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
  const { teamUrl, standings } = parseNuLigaGroupPage(groupHtml, source)
  const teamHtml = await fetchNuLigaHtml(teamUrl)
  if (!verifyNuLigaClub(teamHtml, '11740')) {
    throw new Error('Unexpected club in nuLiga team portrait')
  }

  return leagueTeamSnapshotSchema.parse({ ...parseNuLigaTeamPage(teamHtml, source, teamUrl), standings: standings ?? null })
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

const readTeam = createLeagueTeamCache()

// Opening the directory never populates or refreshes a nuLiga snapshot.
export async function readLeaguePositions(
  sources: Record<string, LeagueSource>,
  now = Date.now(),
  onSnapshot?: (path: string, snapshot: LeagueTeamSnapshot, resultsOnly: boolean) => void,
) {
  const cache = useStorage('cache')
  const season = currentLeagueSeason(now)
  const positions: Record<string, LeaguePosition> = {}
  await Promise.all(Object.entries(sources).map(async ([path, source]) => {
    if (source.season !== season) {
      return
    }
    const entry = await readTeam.peek(sourceCacheKey(source), { read: key => cache.getItem<LeagueCacheEntry>(key) })
    const snapshot = leagueTeamSnapshotSchema.safeParse(entry?.value).data
    if (!snapshot || snapshot.season !== season || snapshot.team.name !== source.teamName
      || Date.parse(snapshot.fetchedAt) > now) {
      return
    }
    const portrait = new URL(snapshot.sourceUrl)
    const group = new URL(source.groupUrl)
    if (portrait.origin !== group.origin || (portrait.searchParams.has('group') && portrait.searchParams.get('group') !== group.searchParams.get('group'))) {
      return
    }
    // A rank can expire overnight while Sunday's recorded scores remain useful.
    const stale = isLeagueSnapshotStale(snapshot, now)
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
    read: key => cache.getItem<LeagueCacheEntry>(key),
    write: (key, entry) => cache.setItem(key, entry),
    defer: (promise) => {
      if ('waitUntil' in event && typeof event.waitUntil === 'function') {
        event.waitUntil(promise)
      }
    },
  }, () => fetchNuLigaTeam(source), options)
}
