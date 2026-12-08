import { describe, expect, it } from 'vitest'
import { parseHomeCalendar } from '../server/utils/homeCalendar'

function parseDetails(...properties: string[]) {
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SFB Test//Calendar//DE',
    'BEGIN:VEVENT',
    'UID:private-id@example.test',
    'DTSTART:20261218T191500Z',
    'DTEND:20261218T211500Z',
    'SUMMARY:Runde fünf',
    ...properties,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  return JSON.parse(JSON.stringify(parseHomeCalendar(calendar, Date.parse('2026-12-05T09:00:00Z'))))[0]
}

describe('public calendar event details', () => {
  it('returns only the intended public fields, with authoritative end time', () => {
    const url = 'https://calendar.google.com/calendar/event?eid=Valid_1'
    expect(parseDetails('LOCATION:Vereinsheim', 'DESCRIPTION:Einlass ab 19 Uhr.\\nEintritt frei.', 'ORGANIZER:mailto:private@example.test', 'ATTENDEE:mailto:private@example.test', `URL:${url}`)).toEqual({
      occurrenceId: expect.stringMatching(/^v1-[a-f0-9]{64}$/u),
      start: '2026-12-18T19:15:00.000Z',
      end: '2026-12-18T21:15:00.000Z',
      allDay: false,
      title: 'Runde fünf',
      location: 'Vereinsheim',
      description: 'Einlass ab 19 Uhr.\nEintritt frei.',
      eventUrl: url,
    })
  })

  it('omits empty or marked-up text and never derives a URL from the UID', () => {
    const event = parseDetails('LOCATION:  ', 'DESCRIPTION:<img src=x onerror=alert(1)>')
    expect(event).not.toHaveProperty('location')
    expect(event).not.toHaveProperty('description')
    expect(event).not.toHaveProperty('eventUrl')
  })

  it('separates equal visible entries from different UIDs', () => {
    const event = (uid: string) => ['BEGIN:VEVENT', `UID:${uid}`, 'DTSTART:20261218T191500Z', 'SUMMARY:Same', 'END:VEVENT']
    const data = ['BEGIN:VCALENDAR', ...event('private-first'), ...event('private-second'), 'END:VCALENDAR'].join('\r\n')
    const events = parseHomeCalendar(data, Date.parse('2026-12-05T09:00:00Z'))
    expect(events).toHaveLength(2)
    expect(events[0]?.occurrenceId).not.toBe(events[1]?.occurrenceId)
    expect(JSON.stringify(events)).not.toContain('private-')
    expect(parseHomeCalendar(data.replaceAll('SUMMARY:Same', 'SUMMARY:Corrected'), Date.parse('2026-12-05T09:00:00Z')).map(e => e.occurrenceId)).toEqual(events.map(e => e.occurrenceId))
  })

  it('bounds long feed text', () => {
    const event = parseDetails(`LOCATION:${'x'.repeat(300)}`, `DESCRIPTION:${'y'.repeat(2000)}`)
    expect(event.location).toHaveLength(180)
    expect(event.description).toHaveLength(1200)
    expect(event.description.endsWith('…')).toBe(true)
  })

  it('includes summer fixtures beyond 90 days but skips events beyond a year', () => {
    const event = (id: string, start: string, title: string) => [
      'BEGIN:VEVENT',
      `UID:${id}`,
      start,
      `SUMMARY:${title}`,
      'END:VEVENT',
    ]
    const columns = [
      'BEGIN:VCALENDAR',
      ...event('summer-open', 'DTSTART;VALUE=DATE:20270729', 'Summer open'),
      ...event('summer-round', 'DTSTART:20270801T140000Z', 'Summer round'),
      ...event('next-year', 'DTSTART;VALUE=DATE:20271209', 'Beyond horizon'),
      'END:VCALENDAR',
    ]
    const events = parseHomeCalendar(columns.join('\r\n'), Date.parse('2026-12-08T09:00:00Z'))
    expect(events.map(event => event.title)).toEqual(['Summer open', 'Summer round'])
  })

  it('accepts the documented Google event URL on a single event', () => {
    const url = 'https://www.google.com/calendar/event?eid=Documented_1'
    expect(parseDetails(`URL:${url}`).eventUrl).toBe(url)
  })

  it('preserves a moved occurrence but omits unverified series links', () => {
    const seriesUrl = 'https://www.google.com/calendar/event?eid=SeriesFixture'
    const event = (...lines: string[]) => ['BEGIN:VEVENT', 'UID:series@example.test', ...lines, 'END:VEVENT']
    const calendar = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SFB Test//Calendar//DE',
      ...event('DTSTART:20261211T190000Z', 'DTEND:20261211T210000Z', 'RRULE:FREQ=WEEKLY;COUNT=3', 'SUMMARY:Vereinsabend', `URL:${seriesUrl}`),
      ...event('RECURRENCE-ID:20261218T190000Z', 'DTSTART:20261219T190000Z', 'DTEND:20261219T210000Z', 'SUMMARY:Verlegter Vereinsabend', `URL:${seriesUrl}`),
      'END:VCALENDAR',
    ].join('\r\n')
    const events = parseHomeCalendar(calendar, Date.parse('2026-12-05T09:00:00Z'))
    const withoutException = calendar.replace(`${event('RECURRENCE-ID:20261218T190000Z', 'DTSTART:20261219T190000Z', 'DTEND:20261219T210000Z', 'SUMMARY:Verlegter Vereinsabend', `URL:${seriesUrl}`).join('\r\n')}\r\n`, '')
    const normal = parseHomeCalendar(withoutException, Date.parse('2026-12-05T09:00:00Z'))
    expect(events[1]?.occurrenceId).toBe(normal[1]?.occurrenceId)
    expect(new Set(events.map(e => e.occurrenceId)).size).toBe(3)
    expect(events.map(({ start, title, eventUrl }) => [start, title, eventUrl])).toEqual([
      ['2026-12-11T19:00:00.000Z', 'Vereinsabend', undefined],
      ['2026-12-19T19:00:00.000Z', 'Verlegter Vereinsabend', undefined],
      ['2026-12-25T19:00:00.000Z', 'Vereinsabend', undefined],
    ])
  })

  it.each([
    'not a URL',
    'http://calendar.google.com/calendar/event?eid=valid',
    'https://calendar.google.com.example.test/calendar/event?eid=valid',
    'https://name@calendar.google.com/calendar/event?eid=valid',
    'https://calendar.google.com:444/calendar/event?eid=valid',
    'https://calendar.google.com/calendar/event?eid=valid#inject',
    'https://calendar.google.com/calendar/u/0/r/settings?eid=valid',
    'https://calendar.google.com/calendar/event?eid=valid&continue=https://example.test',
    'https://calendar.google.com/calendar/event?eid=valid&eid=second',
    'https://calendar.google.com/calendar/event?eid=%3Cb%3E',
    'https://www.google.com.example.test/calendar/event?eid=valid',
    'https://www.google.com@other.example/calendar/event?eid=valid',
    'http://www.google.com/calendar/event?eid=valid',
    'https://www.google.com/calendar/u/0/r/event?eid=valid',
    'https://www.google.com/elsewhere/../calendar/event?eid=valid',
    'https://www.google.com/url?eid=valid',
    'https://www.google.com/calendar/event?eid=valid&continue=https://example.test',
    'https://www.google.com/calendar/event?eid=valid&eid=second',
  ])('rejects malformed or untrusted link %s', (url) => {
    expect(parseDetails(`URL:${url}`)).not.toHaveProperty('eventUrl')
  })
})
