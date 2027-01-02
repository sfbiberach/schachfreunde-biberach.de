import type { LocationQuery } from 'vue-router'
import type { WeekFixture } from '~~/shared/types/clubPulse'
import type { LeagueMatch } from '~~/shared/types/league'
import { stringifyQuery } from 'vue-router'
import { formatFixtureTeam } from './clubWeek'

const teamAliases = ['team[]', 'teams', 'teams[]', 'mannschaft', 'mannschaften', 'mannschaft[]', 'mannschaften[]']

export function scheduleTeamAlias(query: LocationQuery) {
  return teamAliases.find(key => key in query)
}

export function scheduleQuery(query: LocationQuery, filters: Record<string, string | undefined>) {
  const next = { ...query }
  if ('team' in filters) {
    for (const alias of teamAliases) {
      delete next[alias]
    }
  }
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) {
      delete next[key]
    }
    else {
      next[key] = value
    }
  }
  return next
}

export function validScheduleDate(value: unknown, today: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return
  }
  const date = Date.parse(value)
  const start = Number(today.slice(0, 4)) - (today.slice(5, 7) < '07' ? 1 : 0)
  if (value >= `${start}-07-01` && value < `${start + 1}-07-01`
    && Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value) {
    return value
  }
}

// A calendar row can straddle two months or the July season boundary.
// Keep the month the visitor picked it in, including on reload.
export function calendarWeek(value: unknown, anchor: string, month?: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return
  }
  const monday = new Date(value)
  if (monday.getUTCDay() !== 1 || monday.toISOString().slice(0, 10) !== value) {
    return
  }
  const to = new Date(monday.getTime() + 6 * 86_400_000).toISOString().slice(0, 10)
  const start = validScheduleDate(value, anchor)
  const end = validScheduleDate(to, anchor)
  const first = start ?? end
  if (first) {
    return { from: value, to, month: month && end?.startsWith(month) ? month : first.slice(0, 7) }
  }
}

export function scheduleSeason(value: unknown, current: string) {
  if (typeof value !== 'string') {
    return current
  }
  const match = value.match(/^20(\d{2})-(\d{2})$/u)
  return match && Number(match[1]) + 1 === Number(match[2]) && value.replace('-', '/') < current ? value.replace('-', '/') : current
}

// nuLiga replaces the provisional ID with a meeting number when a report appears.
// Use the published round when possible so a change of date keeps the link stable.
function pairingKey(game: Pick<WeekFixture, 'date' | 'round' | 'home' | 'away'>, date?: string) {
  const round = game.round && /^[1-9]\d*$/u.test(game.round) ? `r${game.round}` : undefined
  return [date ?? round ?? game.date, game.home, game.away].join(':')
}

export function fixtureLink(game: WeekFixture, season: string) {
  const query = stringifyQuery({ saison: season.replace('/', '-'), match: pairingKey(game) })
  return `${game.path}?${query}`
}

export function resolveFixture(matches: LeagueMatch[], target: string, singleRoundSeason?: string) {
  let found = matches.filter(game => pairingKey(game) === target || pairingKey(game, game.date) === target)
  // Old links contain no round. Only ignore a changed date for a verified
  // single round robin, never for a partial list or a different season.
  if (!found.length && singleRoundSeason) {
    const date = validScheduleDate(target.slice(0, 10), `${singleRoundSeason.slice(0, 4)}-07-01`)
    if (date) {
      found = matches.filter(game => pairingKey(game, date) === target)
    }
  }
  const id = found.length === 1 ? found[0]?.id : undefined
  return id && matches.filter(game => game.id === id).length === 1 ? id : undefined
}

// A result (or a newly linked report) must never change the row identity or order.
export function scheduleRows(games: WeekFixture[], season: string) {
  return games.toSorted((a, b) => a.date.localeCompare(b.date)
    || (a.time ?? '24:00').localeCompare(b.time ?? '24:00')).map(game => ({
    ...game,
    id: JSON.stringify([game.path, game.date, game.time, game.home, game.away]),
    status: game.result ? 'finished' as const : 'scheduled' as const,
    teamPath: fixtureLink(game, season),
    homeLabel: formatFixtureTeam(game.home, game),
    awayLabel: formatFixtureTeam(game.away, game),
  }))
}

// Keep the full season available when switching views. Only move the entry
// point if the filtered list actually contains a match for this selection.
export function calendarEntryIndex(games: Pick<LeagueMatch, 'date'>[], target?: string | { from: string, to: string }) {
  if (!target) {
    return
  }
  const index = games.findIndex(({ date }) => typeof target === 'string'
    ? date.startsWith(target)
    : date >= target.from && date <= target.to)
  return index >= 0 ? index : undefined
}

// Prefer the whole last matchday, then as many of its results as fit
// alongside the next fixture. Never skip the latest confirmed result.
export function scheduleEntryIndex(games: Pick<LeagueMatch, 'date' | 'id' | 'result'>[], nextId: string | undefined, fits: (start: number, end: number) => boolean) {
  const latest = games.findLastIndex(game => !!game.result?.trim())
  if (latest < 0) {
    return
  }
  const next = games.findIndex(game => game.id === nextId)
  const end = next > latest && fits(latest, next) ? next : latest
  let start = latest
  while (start > 0 && games[start - 1]!.date === games[latest]!.date && fits(start - 1, end)) {
    start--
  }
  return start || undefined
}

// Start on the last completed matchday. Keep at least three rows at
// season end, never split a date or hide just one game behind a button.
export function mobileScheduleStart(games: Pick<LeagueMatch, 'date' | 'result'>[]) {
  let start = Math.min(games.findLastIndex(game => !!game.result?.trim()), games.length - 3)
  while (start > 0 && games[start - 1]!.date === games[start]!.date) {
    start--
  }
  return start > 1 ? start : 0
}

export function validScheduleMonth(value: unknown, today: string) {
  return typeof value === 'string' && validScheduleDate(`${value}-01`, today) ? value : undefined
}
