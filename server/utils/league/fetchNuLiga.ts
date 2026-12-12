import type { RequestEvent } from 'nuxt/server'
import type { LeagueSource } from '../../../shared/types/league'
import type { LeagueCacheEntry } from './teamCache'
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
  return Math.abs(hash >>> 0).toString(36)
}

const readTeam = createLeagueTeamCache()

export function getCachedLeagueTeam(event: RequestEvent, source: LeagueSource, options?: { includeStandings?: boolean }) {
  const cache = useStorage('cache')
  // Reuse Nitro's previous key and value envelope, so existing snapshots remain available.
  const key = `nitro/functions:nuliga-team:${sourceCacheKey(source)}.json`
  return readTeam(key, {
    read: key => cache.getItem<LeagueCacheEntry>(key),
    write: (key, entry) => cache.setItem(key, entry),
    defer: (promise) => {
      if ('waitUntil' in event && typeof event.waitUntil === 'function') {
        event.waitUntil(promise)
      }
    },
  }, () => fetchNuLigaTeam(source), options)
}
