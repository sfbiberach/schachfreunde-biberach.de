import type { ScheduleWeek, WeekFixture } from '../../shared/types/clubPulse'
import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { isClubTraining } from '../../shared/constants/homeCalendar'
import { getBerlinDateKey } from './league'

const range = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function formatMatchWeek(week: { from: string, to: string }) {
  return range.formatRange(new Date(week.from), new Date(week.to))
}

export function filterScheduleWeek(week: ScheduleWeek, path?: string): ScheduleWeek {
  if (!path) {
    return week
  }
  const fixtures = week.fixtures?.filter(game => game.path === path || game.otherPath === path)
    .map(game => game.path === path
      ? game
      : {
          ...game,
          path,
          otherPath: game.path,
          own: game.own === game.home ? game.away : game.home,
        })
  return { ...week, fixtures, partial: week.partial && !fixtures?.length && !week.idle?.includes(path) }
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
