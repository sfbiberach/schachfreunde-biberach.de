import type { ScheduleWeek, WeekFixture } from '../../shared/types/clubPulse'
import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { isClubTraining } from '../../shared/constants/homeCalendar'
import { getBerlinDateKey } from './league'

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

// The directory order keeps URLs stable regardless of the order of clicks.
export function scheduleSelection(paths: string[], query: string | null | (string | null)[] | undefined) {
  const values = Array.isArray(query) ? query : [query]
  const selected = paths.filter(path => values.includes(path.split('/').at(-1)!))
  return selected.length || values.includes('none') ? selected : paths
}

export function scheduleTeamQuery(paths: string[], selected: string[]) {
  const slugs = paths.filter(path => selected.includes(path)).map(path => path.split('/').at(-1)!)
  if (slugs.length === paths.length) {
    return undefined
  }
  return slugs.length > 1 ? slugs : slugs[0] ?? 'none'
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
