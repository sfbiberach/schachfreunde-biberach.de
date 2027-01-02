import type { WeekFixture } from '../shared/types/clubPulse'
import { describe, expect, it } from 'vitest'
import { filterScheduleWeek } from '../app/utils/clubWeek'
import { nextLeagueMatchId, ownScoreSide } from '../app/utils/league'
import { calendarEntryIndex, calendarWeek, fixtureLink, mobileScheduleStart, resolveFixture, scheduleEntryIndex, scheduleQuery, scheduleRows, scheduleSeason, scheduleTeamAlias, validScheduleDate, validScheduleMonth } from '../app/utils/scheduleList'
import { berlinLeagueTime } from '../shared/constants/league'

const first = '/mannschaften/mannschaft-jugend-1'
const second = '/mannschaften/mannschaft-jugend-2'
const fixture: WeekFixture = { date: '2026-12-13', time: '10:00', path: first, home: 'Gast', away: 'SF HN-Biberach 1', own: 'SF HN-Biberach 1' }
const tomorrow = { ...fixture, date: '2027-01-01' }
const later = { ...tomorrow, time: '14:00' }

describe('public fixture list and date selection', () => {
  it('selects the same Monday–Sunday range from either month across New Year', () => {
    const week = { from: '2026-12-28', to: '2027-01-03' }
    expect(calendarWeek(week.from, fixture.date)).toEqual({ ...week, month: '2026-12' })
    expect(calendarWeek(week.from, fixture.date, '2027-01')).toEqual({ ...week, month: '2027-01' })
    expect(calendarWeek(week.from, fixture.date, '2027-02')?.month).toBe('2026-12')
  })

  it('opens the list at the first matching fixture from either side of New Year', () => {
    const games = [fixture, tomorrow, later]
    for (const month of ['2026-12', '2027-01']) {
      const week = calendarWeek('2026-12-28', fixture.date, month)
      expect(calendarEntryIndex(games, week)).toBe(1)
      expect(calendarEntryIndex([fixture], week)).toBeUndefined()
    }
    expect(calendarEntryIndex(games, '2027-01')).toBe(1)
    expect(calendarEntryIndex(games, '2027-01-01')).toBe(1)
    expect(calendarEntryIndex(games, fixture.date)).toBe(0)
    expect(calendarEntryIndex(games, '2027-01-02')).toBeUndefined()
    expect(calendarEntryIndex(games)).toBeUndefined()
  })

  it('keeps partial weeks at both season edges, including when Monday is in June', () => {
    expect(calendarWeek('2026-06-29', fixture.date)?.month).toBe('2026-07')
    expect(calendarWeek('2027-06-28', fixture.date)?.month).toBe('2027-06')
    expect(calendarWeek('2026-10-19', fixture.date)?.to).toBe('2026-10-25')
  })

  it.each(['2026-06-22', '2027-07-05', '2026-12-13', '2026-11-31', '2026-99-99', null, undefined])('rejects invalid or out-of-season week %s', (value) => {
    expect(calendarWeek(value, fixture.date)).toBeUndefined()
  })

  it('removes only team selections on reset, including repeated values and aliases', () => {
    const context = { view: 'calendar', date: '2026-12-13', tag: ['a', 'b'], extra: null }
    const old = {
      ...context,
      'team': ['mannschaft-1', 'mannschaft-2'],
      'teams': 'mannschaft-1',
      'team[]': 'mannschaft-4',
      'mannschaft': 'mannschaft-3',
    }
    expect(scheduleTeamAlias(old)).toBe('team[]')
    expect(scheduleQuery(old, { team: undefined })).toEqual(context)
    expect(scheduleQuery(old, { team: 'mannschaft-2' })).toEqual({ ...context, team: 'mannschaft-2' })
    expect(scheduleQuery({ team: 'mannschaft-1' }, { team: undefined })).toEqual({})
    expect(scheduleQuery(old, { view: undefined })).not.toHaveProperty('view')
  })

  it('keeps all rows and their stable IDs when a simultaneous result arrives', () => {
    const previous = Array.from({ length: 26 }, (_, i) => ({
      ...fixture,
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      result: '3:5',
    }))
    const other = { ...fixture, home: 'Andere', path: second }
    const games = [later, ...previous, tomorrow, other, fixture]
    const rows = scheduleRows(games, '2026/27')
    expect(rows).toHaveLength(30)
    expect(rows.slice(26).map(row => row.home)).toEqual(['Andere', 'Gast', 'Gast', 'Gast'])
    const before = new Date('2026-12-13T08:00:00Z')
    expect(nextLeagueMatchId(rows, before)).toBe(rows[26]!.id)
    const updated = scheduleRows(games.map(game => game === other ? { ...game, result: '4:4' } : game), '2026/27')
    expect(updated.map(row => row.id)).toEqual(rows.map(row => row.id))
    expect(updated[26]).toMatchObject({ status: 'finished', result: '4:4' })
    expect(nextLeagueMatchId(updated, before)).toBe(rows[27]!.id)
    expect(nextLeagueMatchId(updated, new Date('2027-01-02T12:00:00Z'))).toBeUndefined()
    const now = berlinLeagueTime(Date.parse('2026-12-31T23:00:00Z'))
    expect(now.date).toBe('2027-01-01')
  })

  it('keeps the final results with the next game, respecting available space and open scores', () => {
    const games = [fixture, fixture, fixture, { ...fixture, date: '2026-12-19' }, tomorrow]
      .map((game, i) => ({ id: String(i), date: i ? game.date : '2026-11-01', result: i < 3 ? '4:4' : undefined }))
    expect(scheduleEntryIndex(games, '4', () => true)).toBe(1)
    expect(scheduleEntryIndex(games, '4', (a, b) => b - a < 3)).toBe(2)
    expect(scheduleEntryIndex(games, undefined, () => true)).toBe(1)
    expect(scheduleEntryIndex(games.slice(3), '4', () => true)).toBeUndefined()
    expect(scheduleEntryIndex(games.slice(1), '4', () => true)).toBeUndefined()
  })

  it('keeps the latest matchday together with pending and future games on mobile', () => {
    const old = { date: '2026-10-01', result: '2:2' }
    const last = { date: '2026-12-13', result: '3:1' }
    const pending = { date: last.date }
    const games = [...Array.from({ length: 28 }, (_, day) => ({ ...old, date: `2026-10-${String(day + 1).padStart(2, '0')}` })), pending, last, last, tomorrow]
    expect(mobileScheduleStart(games)).toBe(28)
    expect(mobileScheduleStart([old, pending, last, last, tomorrow])).toBe(0)
    expect(mobileScheduleStart([tomorrow, later])).toBe(0)
    expect(mobileScheduleStart([])).toBe(0)
  })

  it('leaves several results visible when the season is over, including tied dates', () => {
    const games = [1, 2, 3, 3, 4, 5].map(day => ({ date: `2026-12-0${day}`, result: '4:4' }))
    expect(mobileScheduleStart(games)).toBe(2)
    expect(mobileScheduleStart(games.slice(-3))).toBe(0)
  })

  it('accepts consecutive earlier seasons only and keeps links in that season', () => {
    const current = '2026/27'
    for (const value of ['2024-27', '2027-28', '2026-27', undefined, ['2025-26']]) {
      expect(scheduleSeason(value, current)).toBe(current)
    }
    const season = scheduleSeason('2025-26', current)
    expect(season).toBe('2025/26')
    const old = { ...fixture, date: '2025-12-07' }
    expect(scheduleRows([old], season!)[0]?.teamPath).toBe(`${first}?saison=2025-26&match=2025-12-07:Gast:SF+HN-Biberach+1`)
    expect(fixtureLink(old, season!)).toEqual(scheduleRows([old], season!)[0]?.teamPath)
    expect(fixtureLink(fixture, current)).toBe(`${first}?saison=2026-27&match=2026-12-13:Gast:SF+HN-Biberach+1`)
  })

  it('keeps the same link when nuLiga publishes a report and refuses ambiguous or missing targets', () => {
    const original = { ...fixture, home: 'SV A & B' }
    const key = new URL(fixtureLink(original, '2026/27'), 'https://example.org').searchParams.get('match')!
    const reported = { ...original, status: 'finished' as const, id: '787', result: '5:3' }
    expect(resolveFixture([reported], key)).toBe('787')
    const scheduled = { ...original, status: 'scheduled' as const, id: key }
    expect(fixtureLink(scheduled, '2026/27')).toBe(fixtureLink(reported, '2026/27'))
    expect(resolveFixture([scheduled], key)).toBe(key)
    expect(resolveFixture([reported, { ...reported, id: '788' }], key)).toBeUndefined()
    expect(resolveFixture([reported, { ...reported, away: 'Other' }], key)).toBeUndefined()
    expect(resolveFixture([reported], '404')).toBeUndefined()
  })

  it('keeps a published round link across weeks and report IDs, and reads old dated links safely', () => {
    const game = { ...fixture, round: '4' }
    const key = (item: WeekFixture) => new URL(fixtureLink(item, '2026/27'), 'https://example.org').searchParams.get('match')!
    const moved = { ...game, date: '2027-01-24', status: 'finished' as const, result: '5:3', id: '787' }
    const other = { ...moved, id: '788', date: '2027-01-31' }
    const legacy = key(fixture)
    expect(key(moved)).toBe(key(game))
    expect(resolveFixture([moved], key(game))).toBe('787')
    expect(resolveFixture([moved], legacy, '2026/27')).toBe('787')
    expect(resolveFixture([{ ...moved, date: fixture.date }], legacy)).toBe('787')
    expect(resolveFixture([moved], legacy)).toBeUndefined()
    expect(resolveFixture([moved], legacy, '2027/28')).toBeUndefined()
    expect(resolveFixture([moved], legacy.replace(fixture.date, '2026-11-31'), '2026/27')).toBeUndefined()
    expect(resolveFixture([moved, other], legacy, '2026/27')).toBeUndefined()
    expect(resolveFixture([moved, other], key(game))).toBeUndefined()
    expect(resolveFixture([moved], key({ ...game, round: '5' }), '2026/27')).toBeUndefined()
    expect(resolveFixture([moved], key({ ...game, home: game.away, away: game.home }))).toBeUndefined()
  })

  it('keeps an unknown start on the same day and never synthesizes an outcome', () => {
    const noTime = { ...fixture, time: undefined }
    const [row] = scheduleRows([noTime], '2026/27')
    expect(row?.status).toBe('scheduled')
    expect(row?.result).toBeUndefined()
    expect(row?.time).toBeUndefined()
  })

  it('selects a derby once and changes the emphasized side only with the owner', () => {
    const game = { ...fixture, home: 'SF HN-Biberach 2', result: '2:2', otherPath: second }
    const week = { from: '2026-12-07', to: fixture.date, fixtures: [game], partial: true }
    for (const paths of [[first, second], [second]]) {
      const games = filterScheduleWeek(week, paths).fixtures!
      expect(games).toHaveLength(1)
      const target = new URL(fixtureLink(games[0]!, '2026/27'), 'https://example.org')
      expect(target.pathname).toBe(paths.includes(first) ? first : second)
      const id = paths.includes(first) ? '111' : '222'
      expect(resolveFixture([{ ...game, id, status: 'finished' }], target.searchParams.get('match')!)).toBe(id)
      expect(ownScoreSide(games[0]!, games[0]!.own)).toBe(paths.includes(first) ? 'away' : 'home')
    }
  })

  it('shares only an explicit month or day and preserves the other filters', () => {
    const query = { week: '2026-12-07', view: 'calendar', team: 'mannschaft-2', extra: 'test' }
    const month = scheduleQuery(query, { week: undefined, date: undefined, month: '2027-01' })
    expect(month).toEqual({ view: 'calendar', team: 'mannschaft-2', extra: 'test', month: '2027-01' })
    expect(scheduleQuery(month, { month: undefined, date: '2027-01-10' }))
      .toEqual({ view: 'calendar', team: 'mannschaft-2', extra: 'test', date: '2027-01-10' })
    for (const value of ['2026-07', '2026-12', '2027-01', '2027-06']) {
      expect(validScheduleMonth(value, fixture.date)).toBe(value)
    }
    for (const value of ['2026-06', '2027-07', '2026-13', '2026-1', '2026-12-30', ['2027-01']]) {
      expect(validScheduleMonth(value, fixture.date)).toBeUndefined()
    }
  })

  it('allows only valid dates in the displayed Berlin season', () => {
    expect(validScheduleDate('2027-01-01', fixture.date)).toBe('2027-01-01')
    for (const value of ['2026-06-30', '2027-02-29', '2027-07-01', '12.12.2026', [fixture.date]]) {
      expect(validScheduleDate(value, fixture.date)).toBeUndefined()
    }
  })
})
