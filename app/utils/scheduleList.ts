import type { LocationQuery } from 'vue-router'
import type { WeekFixture } from '~~/shared/types/clubPulse'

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

export function scheduleList(games: WeekFixture[], now: { date: string, time: string }) {
  const upcoming: WeekFixture[] = []
  const pending: WeekFixture[] = []
  const results: WeekFixture[] = []
  // Weeks and fixtures already arrive in chronological order. Keep the
  // official order of simultaneous games, including youth team derbies.
  for (const game of games) {
    if (game.result) {
      results.push(game)
    }
    else if (game.date < now.date || (game.date === now.date && game.time && game.time <= now.time)) {
      pending.push(game)
    }
    else {
      upcoming.push(game)
    }
  }
  function newest(a: WeekFixture, b: WeekFixture) {
    return b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '')
  }
  return { upcoming, pending: pending.sort(newest), results: results.sort(newest) }
}

export function scheduleDateInMonth(games: WeekFixture[], today: string) {
  const dates = games.filter(game => game.date.slice(0, 7) === today.slice(0, 7))
  return dates.find(game => game.date >= today)?.date ?? dates.at(-1)?.date ?? today
}

export function validScheduleMonth(value: unknown, today: string) {
  return typeof value === 'string' && validScheduleDate(`${value}-01`, today) ? value : undefined
}

// Keep matches from the same day together, even at a page boundary.
export function fixtureLimit(games: WeekFixture[], count: number) {
  let end = Math.min(count, games.length)
  while (end > 0 && end < games.length && games[end]!.date === games[end - 1]!.date) {
    end++
  }
  return end
}
