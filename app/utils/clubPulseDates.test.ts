import { describe, expect, it } from 'vitest'
import { getTournamentTiming, selectClubPulseTournament } from './clubPulseDates'
import { getBerlinDateKey } from './league'

const summer = {
  title: 'Biberacher Schach-Sommer 2026',
  date: '2026-08-07',
  dateEnd: '2026-09-11',
  path: '/turniere/biberacher-schach-sommer',
}
const cup = {
  title: 'Biber-Jugend-Cup',
  date: '2027-03-06',
  path: '/turniere/biber-jugend-cup',
}

describe('club-pulse dates', () => {
  it('does not preselect a dated card in cacheable HTML', () => {
    expect(selectClubPulseTournament([summer, cup], null)).toBeNull()
  })

  it('selects one record for the title, date and link after hydration', () => {
    const date = getBerlinDateKey(new Date('2026-12-03T03:30:00Z'))
    expect(selectClubPulseTournament([summer, cup], date)).toMatchObject(cup)
    expect(selectClubPulseTournament([summer], date)).toBeNull()
  })

  it('uses the Berlin day even when UTC is still on the previous date', () => {
    const before = getBerlinDateKey(new Date('2027-03-05T22:59:59Z'))
    const after = getBerlinDateKey(new Date('2027-03-05T23:00:00Z'))
    expect(getTournamentTiming(cup, before)).toBe('Morgen')
    expect(getTournamentTiming(cup, after)).toBe('Heute')
  })

  it('labels a multi-day event in progress and never calls an expired one today', () => {
    expect(selectClubPulseTournament([cup, summer], '2026-09-11')).toMatchObject(summer)
    expect(getTournamentTiming(summer, '2026-09-11')).toBe('Läuft')
    expect(getTournamentTiming(summer, '2026-09-12')).toBeUndefined()
    expect(selectClubPulseTournament([cup, summer], '2026-09-12')).toMatchObject(cup)
  })
})
