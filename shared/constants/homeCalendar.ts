import type { HomeCalendarEvent, HomeCalendarPreview } from '../types/homeCalendar'

export const HOME_CALENDAR_ID = 'sf.hnbiberach%40gmail.com'
export const HOME_CALENDAR_EMBED = `https://calendar.google.com/calendar/embed?src=${HOME_CALENDAR_ID}&mode=AGENDA&showTitle=0&showDate=0&showNav=0&showPrint=0&showTabs=0&showCalendars=0`

// Only explicit training titles, after the ICS parser has handled exceptions and cancellations.
export function isClubTraining(event: Pick<HomeCalendarEvent, 'title' | 'allDay'>) {
  return !event.allDay && /^(?:Jugendtraining|Training(?: (?:der |für )?(?:Jugend|Erwachsenen?))?|Erwachsenentraining|Herrentraining|Schachtraining)$/iu.test(event.title.trim())
}

const freshFor = 15 * 60_000
export const CALENDAR_MAX_AGE = 24 * 60 * 60_000

export function calendarAge(fetchedAt: string, now: number) {
  const age = now - Date.parse(fetchedAt)
  if (!Number.isFinite(age) || age < 0 || age >= CALENDAR_MAX_AGE) {
    return 'expired'
  }
  return age < freshFor ? 'fresh' : 'stale'
}

const stamp = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Berlin',
})

export function calendarStamp(fetchedAt: string) {
  return stamp.format(new Date(fetchedAt))
}

// The page clock ticks once per minute and can precede a just-completed request.
export function displayedCalendarAge(calendar: Pick<HomeCalendarPreview, 'fetchedAt' | 'stale'>, now: number) {
  const age = calendarAge(calendar.fetchedAt, Math.max(now, Date.parse(calendar.fetchedAt)))
  return age === 'fresh' && calendar.stale ? 'stale' : age
}
