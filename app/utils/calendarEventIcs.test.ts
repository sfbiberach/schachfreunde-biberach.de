import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { calendarEventIcs } from './calendarEventIcs'

const base = {
  title: 'Schach, Jugend; Training',
  start: '2026-12-11T20:15:00+01:00',
  end: '2026-12-11T21:30:00+01:00',
  allDay: false,
}

function parse(text: string) {
  const calendar = new ICAL.Component(ICAL.parse(text))
  return new ICAL.Event(calendar.getFirstSubcomponent('vevent')!)
}

describe('agenda event export', () => {
  it('exports a single timed occurrence in UTC with a stable identifier', async () => {
    const first = parse((await calendarEventIcs(base))!)
    const second = parse((await calendarEventIcs({ ...base, description: 'Korrektur' }, new Date('2027-01-01')))!)
    const future = parse((await calendarEventIcs({ ...base, start: '2027-01-10T20:15:00+01:00', end: '2027-01-10T21:30:00+01:00' }))!)
    expect(first.startDate.toJSDate().toISOString()).toBe('2026-12-11T19:15:00.000Z')
    expect(first.endDate.toJSDate().toISOString()).toBe('2026-12-11T20:30:00.000Z')
    expect(first.summary).toBe(base.title)
    expect(first.uid).toBe(second.uid)
    expect(first.uid).not.toBe(future.uid)
    expect(first.isRecurring()).toBe(false)
  })

  it('preserves exclusive all-day ends and folds escaped UTF-8 text', async () => {
    const description = `${'Äü♞ '.repeat(30)}\nLOCATION:Test; Café, Raum A\\B`
    const text = (await calendarEventIcs({ ...base, description, start: '2026-12-11', end: '2026-12-13', allDay: true }))!
    const event = parse(text)
    expect(event.startDate.isDate).toBe(true)
    expect(event.endDate.toString()).toBe('2026-12-13')
    expect(event.description).toBe(description)
    expect(event.location).toBeFalsy()
    expect(Math.max(...text.split('\r\n').map(line => new TextEncoder().encode(line).length))).toBeLessThanOrEqual(75)
  })

  it('rejects malformed dates and implicit time zones', async () => {
    expect(await calendarEventIcs({ ...base, allDay: true, start: '2026-02-30', end: '2026-03-01' })).toBeUndefined()
    expect(await calendarEventIcs({ ...base, start: '2026-12-11T20:15:00' })).toBeUndefined()
  })
})
