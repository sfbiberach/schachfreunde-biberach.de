import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'

const range = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function comparisonRange(week: { from: string, to: string }) {
  return range.formatRange(new Date(week.from), new Date(week.to))
}

// Deliberately accept only explicit training titles from the public feed.
// Exceptions and cancellations have already been resolved by the ICS parser.
export function nextClubTraining(events: HomeCalendarEvent[], now: number) {
  return events.filter(event =>
    !event.allDay && Date.parse(event.start) > now
    && /^(?:Jugendtraining|Training(?: (?:der |für )?(?:Jugend|Erwachsenen?))?|Erwachsenentraining|Schachtraining)$/iu.test(event.title.trim()),
  ).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0]
}
