import type { LeagueMatch, LeaguePosition, LeagueSeasonSummary } from '../../shared/types/league'
import { getMatchOutcome } from '../../shared/utils/matchOutcome'

export const leagueTableSeparator = 'bg-(--ui-border)'
export const currentLeagueRowClass = 'bg-elevated/65 [&>td:first-child]:shadow-[inset_2px_0_var(--ui-text-muted)]'

// Use the table's own viewport so a swipe or arrow key never moves the entire page.
export function teamTableRegion(heading: string) {
  return {
    'role': 'region',
    'aria-labelledby': heading,
    'tabindex': 0,
    'class': 'min-w-0 max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
  }
}

const leagueOutcomeBadges = {
  win: { label: 'Sieg', color: 'primary', variant: 'subtle', class: 'text-primary-800 dark:text-primary-300' },
  draw: { label: 'Remis', color: 'neutral', variant: 'subtle', class: 'text-highlighted' },
  loss: { label: 'Niederlage', color: 'neutral', variant: 'outline', class: 'text-toned' },
} as const

export function leagueOutcomeBadge(match: Pick<LeagueMatch, 'home' | 'away' | 'result'>, teamName: string) {
  const outcome = getMatchOutcome(match, teamName)
  return outcome && leagueOutcomeBadges[outcome]
}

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

export function formatLeagueProgress({ played, totalGames }: LeagueSeasonSummary) {
  return totalGames
    ? `${played} von ${totalGames} Spielen`
    : `${played} ${played === 1 ? 'Spiel' : 'Spiele'} gespielt`
}

export function formatLeagueRecordHeading(summary: LeagueSeasonSummary) {
  const { played, totalGames, record } = summary
  if (!record) {
    return formatLeagueProgress(summary)
  }
  if (totalGames && totalGames > 1) {
    return `Nach ${formatLeagueProgress(summary)}`
  }
  return played === 1 ? 'Nach einem Spiel' : `Nach ${played} Spielen`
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
