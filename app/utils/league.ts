import type { LeagueMatch, LeaguePosition } from '../../shared/types/league'

export const currentLeagueRowClass = 'bg-elevated/65 [&>td:first-child]:shadow-[inset_2px_0_var(--ui-border-accented)]'

const dateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  timeZone: 'Europe/Berlin',
})

const dateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Berlin',
})

export function formatLeagueDate(date: string) {
  return dateFormatter.format(new Date(`${date}T12:00:00Z`))
}

export function formatLeagueDateTime(value: string) {
  return dateTimeFormatter.format(new Date(value))
}

export function formatLeaguePosition({ rank, total }: LeaguePosition) {
  return `Platz ${rank} von ${total}`
}

export function getBerlinDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Europe/Berlin',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

const berlinTime = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
})

const fixtureDate = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' })

export function leagueFixtureLabel(match: Pick<LeagueMatch, 'date' | 'time'>) {
  const time = match.time === '00:00' ? undefined : match.time
  const date = fixtureDate.format(new Date(match.date))
  return time ? `${date} · ${time}` : date
}

export function nextLeagueMatchId(orderedMatches: readonly LeagueMatch[], now: Date) {
  const today = getBerlinDateKey(now)
  const time = berlinTime.format(now)
  const open = orderedMatches.filter(match => match.status === 'scheduled' && !match.result && match.date >= today)
  // A start time is not a result. On a double round, move to the later
  // fixture at its own start. Keep date-only games behind known times today.
  const timed = open.filter(match => match.date === today && match.time && match.time !== '00:00')
  return (timed.findLast(match => match.time! <= time) ?? timed[0] ?? open[0])?.id
}

function formatBoardPoints(value: string) {
  return value.replace(/[,.]0+$/u, '').replace('.', ',')
}

export function splitLeagueScore(result?: string) {
  const match = result?.match(/^\s*(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)\s*$/u)
  return match ? { home: formatBoardPoints(match[1]!), away: formatBoardPoints(match[2]!) } : null
}

export function formatLeagueScore(result?: string) {
  const score = splitLeagueScore(result)
  return score ? `${score.home}:${score.away}` : result
}

export function ownScoreSide(match: Pick<LeagueMatch, 'home' | 'away' | 'result'>, own: string) {
  if (!own.trim() || !splitLeagueScore(match.result) || (match.home === own) === (match.away === own)) {
    return
  }
  return match.home === own ? 'home' : 'away'
}

export function getMatchOutcome(match: Pick<LeagueMatch, 'home' | 'away' | 'result'>, teamName: string) {
  if (!match.result) {
    return null
  }

  const scores = match.result.split(':').map(score => Number.parseFloat(score.trim().replace(',', '.')))
  if (scores.length !== 2 || scores.some(Number.isNaN)) {
    return null
  }

  const [homeScore, awayScore] = scores as [number, number]
  const teamScore = match.home === teamName ? homeScore : awayScore
  const opponentScore = match.home === teamName ? awayScore : homeScore
  if (teamScore === opponentScore) {
    return 'draw'
  }
  return teamScore > opponentScore ? 'win' : 'loss'
}
