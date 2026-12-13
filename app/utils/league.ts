import type { LeagueMatch, LeaguePosition } from '../../shared/types/league'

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

export function leagueFixtureLabel(match: Pick<LeagueMatch, 'date' | 'time'>, now: Date) {
  const today = getBerlinDateKey(now)
  const time = match.time === '00:00' ? undefined : match.time
  if (match.date < today || (match.date === today && time && time <= berlinTime.format(now))) {
    return 'Ergebnis ausstehend'
  }
  const date = fixtureDate.format(new Date(match.date))
  return time ? `${date} · ${time}` : date
}

export function nextLeagueMatchId(orderedMatches: readonly LeagueMatch[], now: Date) {
  const today = getBerlinDateKey(now)
  const time = berlinTime.format(now)
  return orderedMatches.find((match) => {
    if (match.status !== 'scheduled' || match.result || match.date < today) {
      return false
    }
    // nuLiga uses midnight for an unknown start. Keep date-only matches through that Berlin day.
    return match.date > today || !match.time || match.time === '00:00' || match.time > time
  })?.id
}

export function splitLeagueScore(result?: string) {
  const match = result?.match(/^\s*(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)\s*$/u)
  return match ? { home: match[1]!, away: match[2]! } : null
}

export function getMatchOutcome(match: LeagueMatch, teamName: string) {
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
