import type { HomeCalendarEvent } from '#shared/types/homeCalendar'

function escapeText(value: string) {
  return value.replaceAll('\\', '\\\\').replace(/\r\n?|\n/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;')
}

function fold(line: string) {
  const encoder = new TextEncoder()
  let size = 0
  let folded = ''
  for (const character of line) {
    const bytes = encoder.encode(character).length
    if (size + bytes > 75) {
      folded += '\r\n '
      size = 1
    }
    folded += character
    size += bytes
  }
  return folded
}

function dateValue(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value)
    ? value.replaceAll('-', '')
    : undefined
}

function utcValue(value: string) {
  const date = new Date(value)
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) && dateValue(value.slice(0, 10)) && Number.isFinite(date.valueOf())
    ? date.toISOString().replace(/[-:]|\.\d{3}/g, '')
    : undefined
}

export function calendarEventTimes(event: HomeCalendarEvent) {
  const format = event.allDay ? dateValue : utcValue
  const start = format(event.start)
  const end = format(event.end)
  if (!start || !end || end < start || (event.allDay && end === start)) {
    return
  }
  return { start, end }
}

type ExportEvent = HomeCalendarEvent & { uidKey?: string, transparent?: boolean }

async function eventLines(event: ExportEvent, timestamp: string) {
  const times = calendarEventTimes(event)
  if (!times || !event.title.trim()) {
    return
  }
  const key = event.uidKey ?? JSON.stringify([event.title, event.allDay, times.start])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  const uid = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  const dateType = event.allDay ? ';VALUE=DATE' : ''

  return [
    'BEGIN:VEVENT',
    `UID:${uid}@schachfreunde-biberach.de`,
    `DTSTAMP:${timestamp}`,
    `DTSTART${dateType}:${times.start}`,
    ...(times.end > times.start ? [`DTEND${dateType}:${times.end}`] : []),
    ...(event.transparent ? ['TRANSP:TRANSPARENT'] : []),
    `SUMMARY:${escapeText(event.title)}`,
    ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.description ? [`DESCRIPTION:${escapeText(event.description)}`] : []),
    'END:VEVENT',
  ]
}

export async function calendarEventsIcs(events: ExportEvent[], now = new Date()) {
  const timestamp = utcValue(now.toISOString())
  if (!timestamp || !events.length) {
    return
  }
  const entries = await Promise.all(events.map(event => eventLines(event, timestamp)))
  if (entries.some(entry => !entry)) {
    return
  }
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Schachfreunde Biberach//Vereinsagenda//DE',
    ...entries.flatMap(entry => entry ?? []),
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n')
}

export function calendarEventIcs(event: HomeCalendarEvent, now = new Date()) {
  return calendarEventsIcs([event], now)
}
