import type { LeaguePosition, LeagueTeamSnapshot } from '../types/league'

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

export function berlinLeagueTime(now: number) {
  const parts = berlinClock.formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`,
  }
}

export function currentLeagueSeason(now = Date.now()) {
  const parts = berlinClock.formatToParts(now)
  const year = Number(parts.find(part => part.type === 'year')?.value)
  const month = Number(parts.find(part => part.type === 'month')?.value)
  const start = month < 7 ? year - 1 : year
  return `${start}/${String(start + 1).slice(-2)}`
}

export function leaguePosition({ standings, team, season, fetchedAt }: LeagueTeamSnapshot): LeaguePosition | undefined {
  if (!standings || standings.length < 2 || !standings.some(row => Number(row.played) > 0)) {
    return
  }
  // An official shared rank need not match a team's row number.
  const own = standings.find(row => row.teamName === team.name)
  if (!own || new Set(standings.map(row => row.teamName)).size !== standings.length) {
    return
  }
  const rank = Number(own.rank)
  if (Number.isInteger(rank) && rank > 0 && rank <= standings.length) {
    return { rank, total: standings.length, season, fetchedAt }
  }
}

export function hasOpenLeagueResultInRefreshWindow(snapshot: Pick<LeagueTeamSnapshot, 'matches'>, now = Date.now()) {
  const { date: today, time } = berlinLeagueTime(now)
  // Subtract a calendar day from the Berlin date label, not 24 hours from the current instant.
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10)
  const minute = Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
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
