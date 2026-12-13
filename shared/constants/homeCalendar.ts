import type { HomeCalendarEvent } from '../types/homeCalendar'

export const HOME_CALENDAR_ID = 'sf.hnbiberach%40gmail.com'
export const HOME_CALENDAR_EMBED = `https://calendar.google.com/calendar/embed?src=${HOME_CALENDAR_ID}&mode=AGENDA&showTitle=0&showDate=0&showNav=0&showPrint=0&showTabs=0&showCalendars=0`

// Only explicit training titles, after the ICS parser has handled exceptions and cancellations.
export function isClubTraining(event: Pick<HomeCalendarEvent, 'title' | 'allDay'>) {
  return !event.allDay && /^(?:Jugendtraining|Training(?: (?:der |für )?(?:Jugend|Erwachsenen?))?|Erwachsenentraining|Herrentraining|Schachtraining)$/iu.test(event.title.trim())
}
