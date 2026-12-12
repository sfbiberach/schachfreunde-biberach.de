import type { LeagueMatch } from '../shared/types/league'
import { describe, expect, it } from 'vitest'
import { nextLeagueMatchId } from '../app/utils/league'

const match: LeagueMatch = {
  id: 'first',
  date: '2026-12-13',
  time: '10:00',
  home: 'A',
  away: 'B',
  status: 'scheduled',
}
const later = { ...match, time: '14:00', id: 'second' }

describe('next match in the chronological schedule', () => {
  it('advances at the Berlin start even if a result has not been posted yet', () => {
    const games = [match, later]
    expect(nextLeagueMatchId(games, new Date('2026-12-13T08:59:59Z'))).toBe('first')
    expect(nextLeagueMatchId(games, new Date('2026-12-13T09:00:00Z'))).toBe('second')
    expect(nextLeagueMatchId(games, new Date('2026-12-13T13:00:00Z'))).toBeUndefined()
  })

  it('observes summer time and never marks a finished match or a posted result', () => {
    const games = [
      { ...match, date: '2026-03-29', status: 'finished' as const },
      { ...match, date: '2026-03-29', result: '4:4' },
      { ...later, date: '2026-03-29' },
    ]
    expect(nextLeagueMatchId(games, new Date('2026-03-29T07:00:00Z'))).toBe('second')
    expect(nextLeagueMatchId(games, new Date('2026-03-29T12:00:00Z'))).toBeUndefined()
  })

  it.each(['00:00', undefined])('keeps an unknown start (%s) only until the end of the Berlin day', (time) => {
    const games = [{ ...match, time }]
    expect(nextLeagueMatchId(games, new Date('2026-12-13T22:59:59Z'))).toBe('first')
    expect(nextLeagueMatchId(games, new Date('2026-12-13T23:00:00Z'))).toBeUndefined()
  })
})
