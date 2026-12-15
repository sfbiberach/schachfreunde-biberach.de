import type { WeekFixture } from '../shared/types/clubPulse'
import { describe, expect, it } from 'vitest'
import { filterScheduleWeek } from '../app/utils/clubWeek'
import { ownScoreSide } from '../app/utils/league'
import { fixtureLimit, scheduleDateInMonth, scheduleList, scheduleQuery, scheduleTeamAlias, validScheduleDate, validScheduleMonth } from '../app/utils/scheduleList'
import { berlinLeagueTime } from '../shared/constants/league'

const first = '/mannschaften/mannschaft-jugend-1'
const second = '/mannschaften/mannschaft-jugend-2'
const fixture: WeekFixture = { date: '2026-12-13', time: '10:00', path: first, home: 'Gast', away: 'SF HN-Biberach 1', own: 'SF HN-Biberach 1' }
const tomorrow = { ...fixture, date: '2027-01-01' }
const later = { ...tomorrow, time: '14:00' }

describe('public fixture list and date selection', () => {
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

  it('retains separate games on the same day and orders results newest first', () => {
    const previous = { ...fixture, date: '2026-12-06', result: '4:4' }
    const final = { ...fixture, result: '6,0 : 2,0' }
    const games = [previous, final, tomorrow, later]
    const now = berlinLeagueTime(Date.parse('2026-12-31T23:00:00Z'))
    expect(now.date).toBe('2027-01-01')
    expect(scheduleList(games, now)).toEqual({ upcoming: [tomorrow, later], pending: [], results: [final, previous] })
    expect(scheduleList(games, { ...now, time: '10:00' })).toMatchObject({ upcoming: [later], pending: [tomorrow] })
    expect(scheduleDateInMonth(games, '2026-12-14')).toBe('2026-12-13')
    expect(scheduleDateInMonth(games, '2026-11-02')).toBe('2026-11-02')
  })

  it('keeps an unknown start on the same day and never synthesizes an outcome', () => {
    const noTime = { ...fixture, time: undefined }
    expect(scheduleList([noTime], { date: fixture.date, time: '23:59' }).upcoming).toEqual([noTime])
    expect(scheduleList([noTime], { date: '2026-12-14', time: '00:00' }).pending).toEqual([noTime])
  })

  it('selects a derby once and changes the emphasized side only with the owner', () => {
    const game = { ...fixture, home: 'SF HN-Biberach 2', result: '2:2', otherPath: second }
    const week = { from: '2026-12-07', to: fixture.date, fixtures: [game], partial: true }
    for (const paths of [[first, second], [second]]) {
      const games = filterScheduleWeek(week, paths).fixtures!
      expect(games).toHaveLength(1)
      expect(ownScoreSide(games[0]!, games[0]!.own)).toBe(paths.includes(first) ? 'away' : 'home')
    }
  })

  it('finishes the day at each upcoming page boundary without changing the schedule', () => {
    const games = [fixture, ...Array.from({ length: 6 }, (_, i) => ({ ...tomorrow, time: `1${i}:00` })), { ...later, date: '2027-01-02' }]
    expect(fixtureLimit(games, 6)).toBe(7)
    expect(fixtureLimit(games, 7)).toBe(7)
    expect(fixtureLimit(games, 13)).toBe(8)
    expect(fixtureLimit([], 6)).toBe(0)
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
