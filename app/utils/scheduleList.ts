import type { LocationQuery } from 'vue-router'
import type { WeekFixture } from '~~/shared/types/clubPulse'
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

export function scheduleSeason(value: unknown, current: string) {
  if (typeof value !== 'string') {
    return current
  }
  const match = value.match(/^20(\d{2})-(\d{2})$/u)
  return match && Number(match[1]) + 1 === Number(match[2]) && value.replace('-', '/') < current ? value.replace('-', '/') : current
}

// A result (or a newly linked report) must never change the row identity or order.
export function scheduleRows(games: WeekFixture[], archive?: string) {
  return games.toSorted((a, b) => a.date.localeCompare(b.date)
    || (a.time ?? '24:00').localeCompare(b.time ?? '24:00')).map(game => ({
    ...game,
    id: JSON.stringify([game.path, game.date, game.time, game.home, game.away]),
    status: game.result ? 'finished' as const : 'scheduled' as const,
    teamPath: archive ? `${game.path}?saison=${archive.replace('/', '-')}` : game.path,
    homeLabel: formatFixtureTeam(game.home, game),
    awayLabel: formatFixtureTeam(game.away, game),
  }))
}

export function scheduleDateInMonth(games: WeekFixture[], today: string) {
  const dates = games.filter(game => game.date.slice(0, 7) === today.slice(0, 7))
  return dates.find(game => game.date >= today)?.date ?? dates.at(-1)?.date ?? today
}

export function validScheduleMonth(value: unknown, today: string) {
  return typeof value === 'string' && validScheduleDate(`${value}-01`, today) ? value : undefined
}
