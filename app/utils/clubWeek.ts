import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { getBerlinDateKey } from './league'

const range = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function formatMatchWeek(week: { from: string, to: string }) {
  return range.formatRange(new Date(week.from), new Date(week.to))
}

const startTime = new Intl.DateTimeFormat('de-DE', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Berlin',
})

// Deliberately accept only explicit training titles from the public feed.
// Exceptions and cancellations have already been resolved by the ICS parser.
export function nextClubTraining(events: HomeCalendarEvent[], now: number) {
  const upcoming = events.filter(event =>
    !event.allDay && Date.parse(event.start) > now
    && /^(?:Jugendtraining|Training(?: (?:der |für )?(?:Jugend|Erwachsenen?))?|Erwachsenentraining|Herrentraining|Schachtraining)$/iu.test(event.title.trim()),
  ).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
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
