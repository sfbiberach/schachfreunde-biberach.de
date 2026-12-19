import type { ScheduleWeek, WeekFixture } from '../../shared/types/clubPulse'
import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { isClubTraining } from '../../shared/constants/homeCalendar'
import { getMatchOutcome } from '../../shared/utils/matchOutcome'
import { getBerlinDateKey, ownScoreSide, splitLeagueScore } from './league'

const range = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function scheduleWeekNumber(monday: string) {
  // ISO weeks belong to the year of their Thursday. Use UTC for calendar-day arithmetic.
  const thursday = new Date(monday)
  thursday.setUTCDate(thursday.getUTCDate() + 3)
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  return 1 + Math.floor((thursday.getTime() - yearStart) / (7 * 86_400_000))
}

export function formatScheduleMonday(monday: string) {
  return `KW ${scheduleWeekNumber(monday)} · ${range.format(new Date(monday))}`
}

export function formatMatchWeek(week: { from: string, to: string }) {
  return range.formatRange(new Date(week.from), new Date(week.to))
}

// Legacy multi-team links select the first recognized team in URL order.
export function scheduleSelection(paths: string[], query: string | null | (string | null)[] | undefined) {
  for (const slug of Array.isArray(query) ? query : [query]) {
    const match = paths.find(path => scheduleTeamQuery(path) === slug)
    if (match) {
      return match
    }
  }
  return ''
}

export function scheduleTeamQuery(path: string) {
  return path.split('/').at(-1) || undefined
}

export function filterScheduleWeek(week: ScheduleWeek, selection?: string | string[]): ScheduleWeek {
  if (selection === undefined) {
    return week
  }
  const paths = Array.isArray(selection) ? selection : [selection]
  const known = new Set(week.idle)
  const fixtures: WeekFixture[] = []
  for (const game of week.fixtures ?? []) {
    known.add(game.path)
    if (game.otherPath) {
      known.add(game.otherPath)
    }
    // The first selected team in directory order owns the derby card,
    // regardless of which portrait was returned by the cache first.
    const owner = paths.find(path => path === game.path || path === game.otherPath)
    if (owner === game.path) {
      fixtures.push(game)
    }
    else if (game.otherPath && owner === game.otherPath) {
      fixtures.push({
        ...game,
        path: game.otherPath,
        otherPath: game.path,
        own: game.own === game.home ? game.away : game.home,
      })
    }
  }
  return { ...week, fixtures, partial: week.partial && paths.some(path => !known.has(path)) }
}

// Keep the Berlin calendar week and a shared target in chronological order,
// even when filtering removes every match in one of those weeks.
export function scheduleAgenda(weeks: ScheduleWeek[], selection: string[] | undefined, target?: string, current?: string) {
  return weeks.map(week => filterScheduleWeek(week, selection))
    .filter(week => week.fixtures?.length || week.from === target || week.from === current)
}

// The server lists byes explicitly for partial weeks. A missing fixture
// alone never establishes a bye. A derby has one score and a second team.
export function scheduleSlots(week: ScheduleWeek, teams: { path: string, title: string }[]) {
  return teams.map((team) => {
    const games = week.fixtures?.filter(game => game.path === team.path) ?? []
    const derby = week.fixtures?.find(game => game.otherPath === team.path)
    const opponent = derby && teams.find(other => other.path === derby.path)
    const idle = week.partial === false || week.idle?.includes(team.path)
    return { team, games, opponent, bye: !games.length && !opponent && !!idle }
  })
}

const matchDay = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// The server chooses the relevant week and orders its fixtures by Berlin date
// and time. Keep a single date for both rows, including today's pending games.
export function pulseMatchDay(games: WeekFixture[], today: string) {
  const date = games.find(game => game.date >= today)?.date ?? games.at(-1)?.date
  if (!date) {
    return
  }
  const matches = games.filter(game => game.date === date)
  const single = matches.length === 1
  const heading = date === today
    ? (single ? 'Spiel heute' : 'Spiele heute')
    : date > today
      ? (single ? 'Nächstes Spiel' : 'Nächste Spiele')
      : (single ? 'Letztes Spiel' : 'Letzte Spiele')
  const rows = matches.slice(0, 2).map((game) => {
    function label(name: string) {
      const path = name === game.own ? game.path : game.otherPath
      const team = path?.startsWith('/mannschaften/mannschaft-jugend-') ? 'Jugend ' : 'Biberach '
      return path ? name.replace(/^SF HN-Biberach /u, team) : name
    }
    return {
      homeTeam: game.home === game.own || !!game.otherPath,
      awayTeam: game.away === game.own || !!game.otherPath,
      home: label(game.home),
      away: label(game.away),
      points: splitLeagueScore(game.result),
      own: game.otherPath ? undefined : ownScoreSide(game, game.own),
      detail: game.result || (date >= today && game.time ? game.time : 'offen'),
    }
  })
  return { heading, date, label: matchDay.format(new Date(date)), rows, summary: summarizeFixtures(matches), more: matches.length - rows.length }
}

export function summarizeFixtures(games: WeekFixture[]) {
  const counts = { win: 0, draw: 0, loss: 0 }
  let remaining = games.length
  for (const game of games) {
    // An internal derby has no single club outcome.
    if (game.otherPath || !ownScoreSide(game, game.own)) {
      continue
    }
    const outcome = getMatchOutcome(game, game.own)
    if (outcome) {
      counts[outcome]++
      remaining--
    }
  }

  const total = games.length
  if (remaining) {
    const finished = games.filter(game => game.result).length
    const results = finished === 1 ? '1 Ergebnis' : `${finished} Ergebnisse`
    return `${total} ${total === 1 ? 'Spiel' : 'Spiele'}${finished && finished < total ? ` · ${results}` : ''}`
  }
  return [
    counts.win && (counts.win === 1 ? '1 Sieg' : `${counts.win} Siege`),
    counts.draw && `${counts.draw} Remis`,
    counts.loss && (counts.loss === 1 ? '1 Niederlage' : `${counts.loss} Niederlagen`),
  ].filter(Boolean).join(' · ')
}

export function formatFixtureTeam(name: string, game: WeekFixture) {
  const label = name === game.own && game.path.startsWith('/mannschaften/mannschaft-jugend-')
    ? name.replace(/^SF HN-Biberach /u, 'Biberach Jugend ')
    : name
  return label.replace(/ (?=\d+$)/u, '\u00A0')
}

const startTime = new Intl.DateTimeFormat('de-DE', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Berlin',
})

export function nextClubTraining(events: Pick<HomeCalendarEvent, 'title' | 'start' | 'allDay'>[], now: number) {
  const upcoming = events.filter(event => Date.parse(event.start) > now && isClubTraining(event))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const first = upcoming[0]
  if (!first) {
    return
  }

  const day = getBerlinDateKey(new Date(first.start))
  const times = new Set<string>()
  for (const event of upcoming) {
    const start = new Date(event.start)
    if (getBerlinDateKey(start) !== day) {
      break
    }
    times.add(startTime.format(start))
  }
  return { title: first.title, start: first.start, times: [...times] }
}
