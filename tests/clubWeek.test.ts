import type { LeagueMatch } from '../shared/types/league'
import { describe, expect, it } from 'vitest'
import { filterScheduleWeek, formatScheduleMonday, nextClubTraining, pulseMatchDay, scheduleAgenda, scheduleSelection, scheduleSlots, scheduleTeamQuery, summarizeFixtures } from '../app/utils/clubWeek'
import { formatLeagueDate } from '../app/utils/league'
import { clubSchedule } from '../server/utils/clubPulse'
import { parseHomeCalendar } from '../server/utils/homeCalendar'

const now = Date.parse('2026-12-13T13:00:00Z')
const today = '2026-12-13'
const home = 'SF HN-Biberach 1'
const away = 'SF HN-Biberach 2'
const game: LeagueMatch = { id: '1', date: today, home, away, status: 'finished', result: '3:5' }
function plan(name: string, slug: string, matches: LeagueMatch[]) {
  return {
    path: `/mannschaften/mannschaft-${slug}`,
    title: name,
    snapshot: {
      schemaVersion: 1 as const,
      team: { name },
      season: '2026/27',
      fetchedAt: new Date(now).toISOString(),
      sourceUrl: 'https://example.org/',
      players: [],
      matches,
    },
  }
}

describe('weekly score summary', () => {
  const loss = { path: '/mannschaften/mannschaft-1', date: today, home: 'SC Grunbach 1', away: home, own: home, result: '6,0:2,0' }
  const win = { path: '/mannschaften/mannschaft-3', date: today, home: 'SF HN-Biberach 3', away: 'TSG Öhringen 3', own: 'SF HN-Biberach 3', result: '5,5:2,5' }

  it('shows only the last match day, keeping the home/away order and counting additional fixtures', () => {
    const previous = pulseMatchDay([{ ...win, date: '2026-12-12' }, loss, win, { ...loss, time: '14:00' }], '2026-12-15')
    expect(previous).toMatchObject({ heading: 'Letzte Spiele', date: today, label: '13. Dez.', more: 1 })
    expect(previous?.rows).toMatchObject([
      { home: 'SC Grunbach 1', away: 'Biberach 1', own: 'away', detail: '6,0:2,0', points: { home: '6', away: '2' } },
      { home: 'Biberach 3', away: 'TSG Öhringen 3', own: 'home', detail: '5,5:2,5', points: { home: '5,5', away: '2,5' } },
    ])
    expect(pulseMatchDay([{ ...game, path: '/mannschaften/mannschaft-jugend-1', otherPath: '/mannschaften/mannschaft-jugend-2', own: home }], today)?.rows[0])
      .toMatchObject({ home: 'Jugend 1', away: 'Jugend 2', own: undefined })
    expect(pulseMatchDay([{ ...loss, result: 'NA' }], today)?.rows[0]).toMatchObject({ detail: 'NA', points: null, own: undefined })
  })

  it('shows today before later dates, never assumes a time or a result, and uses the next date for previews', () => {
    const pending = { ...loss, time: '10:00', result: undefined }
    const next = { ...pending, time: undefined, date: '2026-12-14' }
    expect(pulseMatchDay([pending, win, next], today)).toMatchObject({ heading: 'Spiele heute', date: today, rows: [{ detail: '10:00' }, { detail: '5,5:2,5' }] })
    expect(pulseMatchDay([pending, next], '2026-12-14')).toMatchObject({ heading: 'Spiel heute', rows: [{ detail: 'offen' }] })
    expect(pulseMatchDay([next], today)).toMatchObject({ heading: 'Nächstes Spiel', rows: [{ detail: 'offen' }] })
    expect(pulseMatchDay([pending], '2026-12-14')).toMatchObject({ heading: 'Letztes Spiel', rows: [{ detail: 'offen' }] })
    expect(pulseMatchDay([], today)).toBeUndefined()
  })

  it('uses the club side for both home and away fixtures', () => {
    expect(summarizeFixtures([loss, win])).toBe('1 Sieg · 1 Niederlage')
    expect(summarizeFixtures([win, { ...loss, result: '1:7' }, { ...loss, result: '4:4' }])).toBe('2 Siege · 1 Remis')
  })

  it('avoids a misleading club record for open games, derbies and ambiguous scores', () => {
    const pending = { ...win, result: undefined }
    expect(summarizeFixtures([pending])).toBe('1 Spiel')
    expect(summarizeFixtures([pending, loss])).toBe('2 Spiele · 1 Ergebnis')
    expect(summarizeFixtures([{ ...loss, otherPath: win.path }])).toBe('1 Spiel')
    expect(summarizeFixtures([{ ...loss, result: 'NA' }])).toBe('1 Spiel')
    expect(summarizeFixtures([{ ...loss, own: 'SF HN' }])).toBe('1 Spiel')
  })
})

describe('club week and training', () => {
  it('keeps the same week, includes multiple games, counts a derby once and keeps youth separate', () => {
    const teams = [
      plan(home, '1', [game, { ...game, id: '2', date: '2026-12-08', away: 'Test' }]),
      plan(away, '2', [{ ...game, id: 'other-portrait' }]),
      plan(home, 'jugend-1', [game]),
    ]
    const baseline = clubSchedule(teams, today, now).selected()
    expect(baseline).not.toHaveProperty('fixtures')
    const schedule = clubSchedule(teams, today, now, 6)
    const { fixtures, partial, ...sameWeek } = schedule.selected()
    expect(sameWeek).toEqual(baseline)
    expect(fixtures?.map(match => match.away)).toEqual(['Test', away, away])
    expect(partial).toBe(true)
    expect(schedule.weeks().weeks[0]?.fixtures).toEqual(fixtures)
    expect(JSON.stringify(schedule.weeks())).not.toMatch(/players|sourceUrl|teamtable/u)
  })

  it('limits historical fixtures to the requested season and never includes a roster', () => {
    const archived = plan(home, '1', [{ ...game, round: '7', date: '2025-12-14' }])
    archived.snapshot.season = '2025/26'
    archived.snapshot.fetchedAt = '2026-03-15T00:00:00Z'
    const teams = [archived, plan(away, '2', [game])]
    const history = clubSchedule(teams, '2026-06-30', now, 6, '2025/26').weeks()
    expect(history.weeks.flatMap(week => week.fixtures)).toMatchObject([{ round: '7', date: '2025-12-14', result: '3:5' }])
    expect(JSON.stringify(history)).not.toMatch(/players|standings|sourceUrl/u)
    expect(clubSchedule(teams, today, now, 6).weeks().weeks.flatMap(week => week.fixtures))
      .toMatchObject([{ date: today }])
  })

  it('filters a derby by either participant and distinguishes youth, a bye and a missing plan', () => {
    const teams = [
      plan(home, '1', [game]),
      plan(away, '2', [{ ...game, id: 'other-portrait' }]),
      plan(home, 'jugend-1', [{ ...game, away: 'Jugend' }]),
      plan(away, 'jugend-2', [{ ...game, date: '2026-12-06' }, { ...game, id: 'next', date: '2026-12-20' }]),
    ]
    const week = clubSchedule(teams, today, now, 6).weeks().weeks[1]!
    expect(filterScheduleWeek(week)).toBe(week)
    expect(week.fixtures).toHaveLength(2)
    for (const { path, title } of teams.slice(0, 2)) {
      expect(filterScheduleWeek(week, path)).toMatchObject({
        partial: false,
        fixtures: [{ path, home, away, own: title, result: '3:5' }],
      })
    }
    const [one, two, youth, idle] = teams.map(team => team.path) as [string, string, string, string]
    const missing = '/mannschaften/mannschaft-4'
    expect(filterScheduleWeek(week, [one, two])).toMatchObject({ partial: false, fixtures: [{ path: one }] })
    expect(filterScheduleWeek(week, [two, youth])).toMatchObject({ partial: false, fixtures: [{ path: two }, { path: youth }] })
    expect(filterScheduleWeek(week, [idle, one])).toMatchObject({ partial: false, fixtures: [{ path: one }] })
    expect(filterScheduleWeek(week, [one, missing])).toMatchObject({ partial: true, fixtures: [{ path: one }] })
    expect(filterScheduleWeek(week, [idle, missing])).toMatchObject({ partial: true, fixtures: [] })
    expect(filterScheduleWeek(week, [])).toMatchObject({ partial: false, fixtures: [] })
    expect(filterScheduleWeek(week, teams[2]!.path).fixtures).toMatchObject([{ away: 'Jugend' }])
    expect(filterScheduleWeek(week, teams[3]!.path)).toMatchObject({ partial: false, fixtures: [] })
    expect(filterScheduleWeek(week, '/mannschaften/mannschaft-4')).toMatchObject({ partial: true, fixtures: [] })
  })

  it('filters before choosing agenda sections and keeps direct targets without inventing a bye', () => {
    const first = '/mannschaften/mannschaft-jugend-1'
    const second = '/mannschaften/mannschaft-jugend-2'
    const fourth = '/mannschaften/mannschaft-4'
    const derby = { ...game, path: first, otherPath: second, own: home }
    const weeks = [
      { from: '2026-11-30', to: '2026-12-06', fixtures: [{ ...game, path: fourth, own: home }] },
      { from: '2026-12-07', to: '2026-12-13', fixtures: [derby] },
      { from: '2026-12-14', to: '2026-12-20', fixtures: [], partial: true, idle: [first] },
      { from: '2026-12-21', to: '2026-12-27', fixtures: [] },
    ]
    expect(scheduleAgenda(weeks, undefined).map(week => week.from)).toEqual(['2026-11-30', '2026-12-07'])
    expect(scheduleAgenda(weeks, [first, second], '2026-11-30')).toMatchObject([
      { from: '2026-11-30', fixtures: [] },
      { from: '2026-12-07', fixtures: [derby] },
    ])
    expect(scheduleAgenda(weeks, [second], '2026-12-14')).toMatchObject([
      { fixtures: [{ path: second, own: away }] },
      { partial: true, fixtures: [] },
    ])
    expect(scheduleAgenda(weeks, [first], '2026-12-14').at(-1)?.partial).toBe(false)
    expect(scheduleAgenda(weeks, [fourth], '2026-12-21').at(-1)?.from).toBe('2026-12-21')
  })

  it('keeps Berlin KW 51 between the previous results and the next round during a break', () => {
    const monday = '2026-12-14'
    const time = Date.parse('2026-12-13T23:01:00Z')
    const team = plan(home, '1', [game, { ...game, id: 'next', date: '2027-01-10', status: 'scheduled', result: undefined }])
    team.snapshot.fetchedAt = new Date(time).toISOString()
    const { weeks, current, start } = clubSchedule([team], monday, time, 2).weeks()
    expect(start).toBe('2026-12-07')
    expect(current).toBe(monday)
    const agenda = scheduleAgenda(weeks, undefined, current, current)
    expect(agenda.map(week => week.from)).toEqual([start, monday, '2027-01-04'])
    expect(agenda[1]).toMatchObject({ partial: true, fixtures: [] })
    expect(scheduleAgenda(weeks, [team.path], '2026-12-28', current)).toMatchObject([
      { from: start, fixtures: [{ result: '3:5' }] },
      { from: monday, partial: false, fixtures: [] },
      { from: '2026-12-28', fixtures: [] },
      { from: '2027-01-04', fixtures: [{ date: '2027-01-10' }] },
    ])
  })

  it('keeps the actual week once with upcoming games and after filtering them out', () => {
    const first = '/mannschaften/mannschaft-1'
    const fourth = '/mannschaften/mannschaft-4'
    const current = '2026-12-14'
    const fixture = { ...game, date: '2026-12-20', path: first, own: home, result: undefined }
    const weeks = [{ from: current, to: '2026-12-20', fixtures: [fixture], partial: true, idle: [fourth] }]
    expect(scheduleAgenda(weeks, [first, fourth], current, current)).toMatchObject([{ fixtures: [fixture], partial: false }])
    expect(scheduleAgenda(weeks, [fourth], current, current)).toMatchObject([{ fixtures: [], partial: false }])
    expect(scheduleAgenda(weeks, ['/mannschaften/mannschaft-2'], current, current)).toMatchObject([{ fixtures: [], partial: true }])
  })

  it('keeps six directory slots, double rounds, one derby and verified byes separate from unknowns', () => {
    const teams = ['1', '2', '3', '4', 'jugend-1', 'jugend-2'].map(slug => ({ path: `/mannschaften/mannschaft-${slug}`, title: slug }))
    const first = { ...game, path: teams[0]!.path, own: home }
    const derby = { ...first, path: teams[4]!.path, otherPath: teams[5]!.path }
    const week = {
      from: '2026-12-07',
      to: today,
      partial: true,
      idle: [teams[2]!.path],
      fixtures: [derby, { ...first, date: '2026-12-12' }, first],
    }
    const slots = scheduleSlots(week, teams)
    expect(slots.map(slot => slot.team.title)).toEqual(['1', '2', '3', '4', 'jugend-1', 'jugend-2'])
    expect(slots.map(slot => slot.games.length)).toEqual([2, 0, 0, 0, 1, 0])
    expect(slots.map(slot => slot.bye)).toEqual([false, false, true, false, false, false])
    expect(slots[5]?.opponent).toEqual(teams[4])
    const reversed = { ...derby, path: derby.otherPath, otherPath: derby.path, own: away }
    const both = teams.slice(4).map(team => team.path)
    expect(filterScheduleWeek({ ...week, fixtures: [reversed] }, both).fixtures).toEqual([derby])
    const second = teams[5]!
    expect(scheduleSlots(filterScheduleWeek(week, second.path), [second])).toMatchObject([
      { games: [{ path: second.path, own: away }], bye: false },
    ])
    expect(scheduleSlots({ ...week, partial: false }, teams)[1]?.bye).toBe(true)
    expect(scheduleSlots({ from: week.from, to: today }, teams).some(slot => slot.bye)).toBe(false)
  })

  it('keeps single team links and normalizes legacy combinations to the first valid team', () => {
    const paths = ['1', '2', '3', '4', 'jugend-1', 'jugend-2'].map(id => `/mannschaften/mannschaft-${id}`)
    for (const path of paths) {
      expect(scheduleSelection(paths, scheduleTeamQuery(path))).toBe(path)
    }
    const selected = scheduleSelection(paths, [null, 'unknown', 'mannschaft-jugend-2', 'mannschaft-1', 'mannschaft-1'])
    expect(selected).toBe(paths[5])
    expect(scheduleTeamQuery(selected)).toBe('mannschaft-jugend-2')
    expect(scheduleSelection(paths, ['mannschaft-1', 'mannschaft-jugend-2'])).toBe(paths[0])
    for (const query of [undefined, null, 'none', 'unknown', ['unknown', 'none']]) {
      expect(scheduleSelection(paths, query)).toBe('')
      expect(scheduleTeamQuery(scheduleSelection(paths, query))).toBeUndefined()
    }
  })

  it.each([
    ['2026-11-30', 'KW 49 · 30. Nov. 2026'],
    ['2026-12-28', 'KW 53 · 28. Dez. 2026'],
    ['2027-01-04', 'KW 1 · 4. Jan. 2027'],
    ['2025-12-29', 'KW 1 · 29. Dez. 2025'],
  ])('labels the selected Monday %s with its ISO week and calendar date', (monday, label) => {
    expect(formatScheduleMonday(monday)).toBe(label)
  })

  it('labels the Monday of a Berlin match week across New Year', () => {
    const week = clubSchedule([], '2027-01-01', Date.parse('2026-12-31T23:15Z'), 6).weeks()
    expect(week.current).toBe('2026-12-28')
    expect(formatLeagueDate(week.current)).toBe('Mo., 28. Dez. 2026')
    expect(formatLeagueDate('2027-01-04')).toBe('Mo., 04. Jan. 2027')
  })

  it('bounds the calendar to cached weeks, distinguishes a covered gap from missing data and omits unconfirmed scores', () => {
    const team = plan(home, '1', [game, { ...game, id: '3', date: '2026-12-27', status: 'scheduled', result: '0:0' }])
    const weeks = clubSchedule([team], today, now, 1).weeks().weeks
    expect(weeks).toHaveLength(3)
    expect(weeks[1]).toMatchObject({ fixtures: [], partial: false })
    expect(weeks[2]?.fixtures?.[0]?.result).toBeUndefined()
    expect(clubSchedule([], today, now, 6).selected()).toMatchObject({ fixtures: [], partial: true })
  })

  it('keeps the calendar week selectable separately from the Berlin opening week', () => {
    const monday = Date.parse('2026-12-14T07:07:00Z')
    const next = { ...game, id: 'next', date: '2026-12-27', status: 'scheduled' as const, result: undefined, time: '10:00' }
    const team = plan(home, '1', [game, next])
    team.snapshot.fetchedAt = new Date(monday).toISOString()
    const directory = (count: number) => clubSchedule([team], '2026-12-14', monday, count).weeks()
    expect(directory(1)).toMatchObject({ start: '2026-12-07', current: '2026-12-14' })
    expect(directory(1).weeks[1]).toMatchObject({ fixtures: [], partial: false })
    expect(directory(2).weeks[1]).toMatchObject({ fixtures: [], partial: true })
    team.snapshot.matches.push({ ...next, id: 'wed', date: '2026-12-16', time: '08:07' })
    expect(directory(1).start).toBe('2026-12-14')
    expect(clubSchedule([team], '2026-12-14', monday - 1, 1).weeks().start).toBe('2026-12-07')
  })

  it('uses the full cached plan to bound past byes without advertising expired future fixtures', () => {
    const monday = Date.parse('2026-12-14T08:08Z')
    const before = { ...game, id: 'before', date: '2026-12-06' }
    const later: LeagueMatch = { ...game, id: 'later', date: '2027-01-10', status: 'scheduled', result: undefined }
    const playing = { ...plan(home, '1', [game, later]), historyOnly: true }
    const idle = { ...plan(away, '2', [before, later]), historyOnly: true }
    const directory = () => clubSchedule([playing, idle], '2026-12-14', monday, 2).weeks()
    expect(directory().weeks.slice(1)).toMatchObject([
      { from: '2026-12-07', partial: false, fixtures: [{ result: '3:5' }] },
      { from: '2026-12-14', partial: true, fixtures: [] },
    ])
    expect(clubSchedule([idle], '2026-12-14', monday, 1).weeks().weeks[1])
      .toMatchObject({ from: '2026-12-07', partial: false, fixtures: [] })

    // No portrait, no earlier round, no later round, or a snapshot from
    // before the end date: the other team's known game cannot fill the gap.
    expect(clubSchedule([playing], '2026-12-14', monday, 2).selected().partial).toBe(true)
    for (const matches of [[later], [before], [before, { ...later, home: 'X', away: 'Y' }]]) {
      idle.snapshot.matches = matches
      expect(directory().weeks.find(week => week.from === '2026-12-07')?.partial).toBe(true)
    }
    idle.snapshot.matches = [before, later]
    idle.snapshot.fetchedAt = '2026-12-12T22:59:00Z'
    expect(directory().weeks[1]?.partial).toBe(true)
    idle.snapshot.fetchedAt = '2026-12-12T23:00:00Z'
    expect(directory().weeks[1]?.partial).toBe(false)
  })

  it('separates a known fixture with no reported result from a missing team plan', () => {
    const monday = Date.parse('2026-12-14T08:08Z')
    const pending = { ...plan(home, '1', [{ ...game, status: 'scheduled', result: undefined }]), historyOnly: true }
    const week = clubSchedule([pending], '2026-12-14', monday, 1).selected()
    expect(week).toMatchObject({ from: '2026-12-07', partial: false, fixtures: [{ home, away }] })
    expect(week.fixtures?.[0]?.result).toBeUndefined()
    expect(clubSchedule([pending], '2026-12-14', monday, 2).selected().partial).toBe(true)
  })

  it('selects only the explicitly listed 18:00 Berlin youth training, ignoring cancelled, test and 960 events', () => {
    const calendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', ...['Training', 'Test Jugendtraining', 'Jugendtraining', '960er-Meisterschaft Runde 5'].flatMap((title, i) => [
      'BEGIN:VEVENT',
      `UID:${i}`,
      `SUMMARY:${title}`,
      ...(i ? [] : ['STATUS:CANCELLED']),
      `DTSTART:20261218T${['1500', '1600', '1700', '1915'][i]}00Z`,
      'END:VEVENT',
    ]), 'END:VCALENDAR'].join('\r\n')
    const events = parseHomeCalendar(calendar, now)
    expect(events).toHaveLength(3)
    expect(nextClubTraining(events, now)).toMatchObject({ title: 'Jugendtraining', start: '2026-12-18T17:00:00.000Z', times: ['18:00'] })
    expect(nextClubTraining(events, Date.parse('2026-12-18T17:15:00Z'))).toBeUndefined()
    expect(nextClubTraining([], now)).toBeUndefined()
  })

  it('groups upcoming training times on the first Berlin day and preserves the remaining single title', () => {
    const training = (title: string, start: string) => ({ title, start, end: start, allDay: false })
    const events = [
      training('Herrentraining', '2026-12-18T19:15:00Z'),
      training('Erwachsenentraining', '2026-12-18T23:00:00Z'),
      training('Jugendtraining', '2026-12-18T17:00:00Z'),
      training('Training', '2026-12-18T17:00:00Z'),
    ]
    expect(nextClubTraining(events, now)?.times).toEqual(['18:00', '20:15'])
    expect(nextClubTraining(events, Date.parse('2026-12-18T17:00:00Z'))).toMatchObject({
      title: 'Herrentraining',
      times: ['20:15'],
    })
    expect(nextClubTraining(events, Date.parse('2026-12-18T19:15:00Z'))).toMatchObject({
      title: 'Erwachsenentraining',
      times: ['00:00'],
    })
    expect(nextClubTraining(events, Date.parse('2026-12-18T23:00:00Z'))).toBeUndefined()
  })
})
