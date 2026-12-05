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

  it('bounds long feed text', () => {
    const event = parseDetails(`LOCATION:${'x'.repeat(300)}`, `DESCRIPTION:${'y'.repeat(2000)}`)
    expect(event.location).toHaveLength(180)
    expect(event.description).toHaveLength(1200)
    expect(event.description.endsWith('…')).toBe(true)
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
  ])('rejects malformed or untrusted link %s', (url) => {
    expect(parseDetails(`URL:${url}`)).not.toHaveProperty('eventUrl')
  })
})
