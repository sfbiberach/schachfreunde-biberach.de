import type { WeekFixture } from '../shared/types/clubPulse'
import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { calendarEventsIcs } from '../app/utils/calendarEventIcs'
import { filterScheduleWeek } from '../app/utils/clubWeek'
import { scheduleEvents } from '../app/utils/scheduleIcs'

const path = '/mannschaften/mannschaft-jugend-1'
const otherPath = '/mannschaften/mannschaft-jugend-2'
const game: WeekFixture = { path, otherPath, own: 'SF 1', home: 'SF 1', away: 'SF 2', date: '2026-12-13', time: '10:00', round: '2' }
const events = (games: WeekFixture[]) => scheduleEvents(games, '2026/27')

async function imported(games: WeekFixture[]) {
  const text = (await calendarEventsIcs(events(games)))!
  expect(text).not.toMatch(/DTEND|RRULE|METHOD:REQUEST/u)
  return new ICAL.Component(ICAL.parse(text)).getAllSubcomponents('vevent').map(entry => new ICAL.Event(entry))
}

describe('season export', () => {
  it('round-trips Berlin winter and summer kickoffs without inventing a duration', async () => {
    const matches = await imported([game, { ...game, date: '2027-04-11', round: '8' }])
    expect(matches.map(match => match.startDate.toJSDate().toISOString())).toEqual(['2026-12-13T09:00:00.000Z', '2027-04-11T08:00:00.000Z'])
    expect(new Set(matches.map(match => match.uid)).size).toBe(2)
    expect(matches[0]?.summary).toBe('Jugend: SF 1 – SF 2')
  })

  it('keeps one derby UID across selections, score changes and a rescheduled round', async () => {
    const adult = { ...game, path: '/mannschaften/mannschaft-1', otherPath: undefined }
    const week = { from: '2026-12-07', to: game.date, fixtures: [game, adult] }
    const all = await imported(week.fixtures)
    expect(all[0]?.uid).not.toBe(all[1]?.uid)
    for (const selected of [path, otherPath]) {
      const filtered = filterScheduleWeek(week, selected).fixtures!
      const data = await imported(filtered.map(row => ({ ...row, time: '11:00', result: '2:2' })))
      expect(data).toHaveLength(1)
      expect(data[0]?.uid).toBe(all[0]?.uid)
    }
  })

  it.each([undefined, '00:00'])('keeps a date-only fixture (%s) without reserving the day', async (time) => {
    const text = (await calendarEventsIcs(events([{ ...game, time }, { ...game, round: '3' }])))!
    const entries = new ICAL.Component(ICAL.parse(text)).getAllSubcomponents('vevent')
    expect(entries).toHaveLength(2)
    const untimed = new ICAL.Event(entries[0]!)
    expect(untimed.startDate.isDate).toBe(true)
    expect(untimed.startDate.toString()).toBe('2026-12-13')
    expect(untimed.endDate.toString()).toBe('2026-12-14')
    expect(untimed.summary).toBe('Jugend: SF 1 – SF 2 (ohne Uhrzeit)')
    expect(entries[0]?.getFirstPropertyValue('transp')).toBe('TRANSPARENT')
    expect(untimed.uid).toBe((await imported([game]))[0]?.uid)
    expect(entries[1]?.hasProperty('transp')).toBe(false)
    expect(new ICAL.Event(entries[1]!).startDate.isDate).toBe(false)
  })

  it('skips invalid dates and invalid, non-existent or ambiguous starts', async () => {
    const invalid: WeekFixture[] = [{ ...game, date: '2026-02-30', time: undefined }, { ...game, time: '27:18' }]
    invalid.push({ ...game, date: '2027-03-28', time: '02:30' }, { ...game, date: '2026-10-25', time: '02:30' })
    expect(events(invalid)).toEqual([])
    expect(await calendarEventsIcs([])).toBeUndefined()
  })
})
