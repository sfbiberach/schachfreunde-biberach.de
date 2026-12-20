import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { createHash } from 'node:crypto'
import ICAL from 'ical.js'
import { HOME_CALENDAR_ID } from '../../shared/constants/homeCalendar'

const feed = `https://calendar.google.com/calendar/ical/${HOME_CALENDAR_ID}/public/basic.ics`
const byteLimit = 256 * 1024
const horizon = 365 * 86_400_000
const maxEvents = 200
const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function cancelled(component: ICAL.Component) {
  const status = component.getFirstPropertyValue('status')
  return typeof status === 'string' && status.toUpperCase() === 'CANCELLED'
}

function isPrivate(component: ICAL.Component) {
  const access = component.getFirstPropertyValue('class')
  return typeof access === 'string' && ['PRIVATE', 'CONFIDENTIAL'].includes(access.toUpperCase())
}

function publicText(value: unknown, limit: number) {
  if (typeof value !== 'string' || /<[^>]*>/u.test(value) || /\p{Cc}/u.test(value.replace(/[\t\n\r]/gu, ''))) {
    return undefined
  }
  const text = value.trim()
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text || undefined
}

export function googleEventUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 1024) {
    return undefined
  }
  const url = URL.parse(value)
  if (!url || url.username || url.password || url.hash) {
    return undefined
  }
  const allowed = url.origin === 'https://calendar.google.com'
    ? /^\/calendar\/(?:u\/\d+\/r\/)?event$/u.test(url.pathname)
    : value.startsWith('https://www.google.com/calendar/event?')
      && url.origin === 'https://www.google.com' && url.pathname === '/calendar/event'
  if (!allowed) {
    return undefined
  }
  const params = [...url.searchParams]
  const id = url.searchParams.get('eid')
  if (params.length !== 1 || !id || !/^[\w-]{1,768}$/u.test(id)) {
    return undefined
  }
  return url.href
}

export function parseHomeCalendar(source: string, now: number) {
  if (!/^BEGIN:VCALENDAR\r?\n[\s\S]*\nEND:VCALENDAR$/iu.test(source.trim())) {
    throw new Error('Incomplete calendar')
  }
  const root = new ICAL.Component(ICAL.parse(source))
  if (root.name !== 'vcalendar') {
    throw new Error('Invalid calendar')
  }
  const groups = new Map<string, ICAL.Component[]>()
  for (const component of root.getAllSubcomponents('vevent')) {
    const uid = component.getFirstPropertyValue('uid')
    if (typeof uid !== 'string' || !uid) {
      throw new Error('Missing UID')
    }
    const entries = groups.get(uid)
    if (entries) {
      entries.push(component)
    }
    else {
      groups.set(uid, [component])
    }
  }
  const startDay = berlin.format(now)
  const endDay = berlin.format(now + horizon)
  const result: HomeCalendarEvent[] = []
  function add(item: ICAL.Event, start: ICAL.Time, end?: ICAL.Time, eventUrl?: string, original?: ICAL.Time) {
    if (cancelled(item.component) || isPrivate(item.component) || !item.summary || !start) {
      return
    }
    const first = start.isDate ? start.toString() : new Date(start.toUnixTime() * 1000).toISOString()
    const last = end?.isDate ? end.toString() : end ? new Date(end.toUnixTime() * 1000).toISOString() : first
    const active = start.isDate
      ? (last !== first ? last > startDay : first >= startDay) && first <= endDay
      : Date.parse(last) >= now && Date.parse(first) <= now + horizon
    if (active) {
      const location = publicText(item.component.getFirstPropertyValue('location'), 180)
      const description = publicText(item.component.getFirstPropertyValue('description'), 1200)
      const slot = original && (original.isDate ? original.toString() : original.toUnixTime())
      const occurrenceId = `v1-${createHash('sha256').update(JSON.stringify([item.uid, slot ?? null])).digest('hex')}`
      result.push({ occurrenceId, title: item.summary.trim().slice(0, 180), start: first, end: last, allDay: start.isDate, location, description, eventUrl })
    }
  }
  let budget = 30_000
  for (const components of groups.values()) {
    const masters = components.filter(c => !c.hasProperty('recurrence-id'))
    if (masters.length !== 1) {
      throw new Error('Ambiguous calendar event')
    }
    const master = masters[0]!
    if (cancelled(master) || isPrivate(master)) {
      continue
    }
    if (!master.hasProperty('dtstart')) {
      throw new Error('Missing event start')
    }
    const exceptions = components.filter(c => c !== master)
    if (exceptions.some(c => c.getFirstProperty('recurrence-id')?.getParameter('range'))) {
      throw new Error('Range override needs validation')
    }
    const activeExceptions = exceptions.filter(c => !cancelled(c)).map(c => new ICAL.Event(c))
    const event = new ICAL.Event(master, { exceptions: activeExceptions })
    const replaced = new Set(exceptions.map(c => c.getFirstPropertyValue('recurrence-id')?.toString()))
    const dates = [event, ...activeExceptions].flatMap(e => [e.startDate, e.endDate])
    if (dates.some(d => d && !d.isDate && d.zone.tzid === 'floating')) {
      throw new Error('Unresolved event timezone')
    }
    for (const exception of activeExceptions) {
      add(exception, exception.startDate, exception.endDate, undefined, exception.recurrenceId)
    }
    if (!event.isRecurring()) {
      const eventUrl = exceptions.length ? undefined : googleEventUrl(master.getFirstPropertyValue('url'))
      add(event, event.startDate, event.endDate, eventUrl)
      continue
    }
    // A series URL, even if repeated on an exception, does not identify an occurrence.
    const iterator = event.iterator()
    for (let occurrence = iterator.next(); occurrence; occurrence = iterator.next()) {
      if (--budget < 0) {
        throw new Error('Recurrence limit exceeded')
      }
      if (occurrence.isDate ? occurrence.toString() > endDay : occurrence.toUnixTime() * 1000 > now + horizon) {
        break
      }
      if (replaced.has(occurrence.toString())) {
        continue
      }
      const detail = event.getOccurrenceDetails(occurrence)
      add(detail.item, detail.startDate, detail.endDate, undefined, occurrence)
    }
  }
  return result.filter(e => e.title).sort((a, b) => a.start.localeCompare(b.start)).slice(0, maxEvents)
}

export async function fetchHomeCalendar(fetcher: typeof fetch = fetch) {
  const res = await fetcher(feed, { signal: AbortSignal.timeout(3500), redirect: 'manual', cache: 'no-store' })
  if (!res.ok || !res.body || !res.headers.get('content-type')?.includes('text/calendar')) {
    throw new Error('Calendar unavailable')
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let source = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) {
        source += decoder.decode()
        if (!/^VERSION:2\.0\r?$/imu.test(source)) {
          throw new Error('Missing calendar version')
        }
        return parseHomeCalendar(source, Date.now())
      }
      bytes += value.length
      if (bytes > byteLimit) {
        throw new Error('Calendar too large')
      }
      source += decoder.decode(value, { stream: true })
    }
  }
  finally {
    await reader.cancel().catch(() => {})
  }
}
