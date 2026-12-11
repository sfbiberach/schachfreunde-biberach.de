import type { LeagueTeamSnapshot } from '../types/league'

export const LEAGUE_CACHE_MAX_AGE_SECONDS = 6 * 60 * 60
export const LEAGUE_CACHE_MAX_AGE_MS = LEAGUE_CACHE_MAX_AGE_SECONDS * 1000
export const LEAGUE_MATCHDAY_MAX_AGE_MS = 30 * 60 * 1000
const EXPECTED_MATCH_MINUTES = 3 * 60
const DAY_MS = 86_400_000

const berlinClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function hasOpenLeagueResultInRefreshWindow(snapshot: Pick<LeagueTeamSnapshot, 'matches'>, now = Date.now()) {
  const parts = berlinClock.formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value
  const today = `${part('year')}-${part('month')}-${part('day')}`
  // Subtract a calendar day from the Berlin date label, not 24 hours from the current instant.
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10)
  const minute = Number(part('hour')) * 60 + Number(part('minute'))
  return snapshot.matches.some((match) => {
    if (match.status !== 'scheduled' || match.result) {
      return false
    }
    if (match.date !== today && match.date !== yesterday) {
      return false
    }
    const [hour, minuteOfHour] = (match.time ?? '10:00').split(':').map(Number)
    const kickoff = (hour ?? 10) * 60 + (minuteOfHour ?? 0)
    const elapsed = minute + (match.date === yesterday ? 24 * 60 : 0) - kickoff
    return elapsed >= EXPECTED_MATCH_MINUTES
  })
}

export function isLeagueSnapshotStale(snapshot: Pick<LeagueTeamSnapshot, 'fetchedAt' | 'matches'>, now = Date.now()) {
  const fetchedAtTime = Date.parse(snapshot.fetchedAt)
  const maxAge = hasOpenLeagueResultInRefreshWindow(snapshot, now) ? LEAGUE_MATCHDAY_MAX_AGE_MS : LEAGUE_CACHE_MAX_AGE_MS
  return !Number.isFinite(fetchedAtTime) || now - fetchedAtTime >= maxAge
}
