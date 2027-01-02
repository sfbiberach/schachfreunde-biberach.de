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
const next = { ...match, date: '2026-12-20', id: 'next' }

describe('highlight in the chronological schedule', () => {
  it.each(['08:59:59', '09:00:00', '09:00:01', '10:00:00', '22:59:59'])('retains today’s fixture at %s UTC', (time) => {
    expect(nextLeagueMatchId([match, next], new Date(`2026-12-13T${time}Z`))).toBe('first')
  })

  it('uses the most recently started match in a double round until a score is known', () => {
    const games = [match, later, next]
    expect(nextLeagueMatchId(games, new Date('2026-12-13T10:00:00Z'))).toBe('first')
    expect(nextLeagueMatchId(games, new Date('2026-12-13T13:00:00Z'))).toBe('second')
    expect(nextLeagueMatchId([{ ...match, result: '4:4' }, later, next], new Date('2026-12-13T10:00:00Z'))).toBe('second')
  })

  it.each(['4:4', 'verlegt', 'abgesagt', 'verschoben'])('skips a posted score or change (%s)', (result) => {
    expect(nextLeagueMatchId([{ ...match, result }, next], new Date('2026-12-13T10:00:00Z'))).toBe('next')
  })

  it('observes Berlin midnight on a summer time change and skips finished matches', () => {
    const games = [
      { ...match, date: '2026-03-29', status: 'finished' as const },
      { ...later, date: '2026-03-29' },
    ]
    expect(nextLeagueMatchId(games, new Date('2026-03-29T07:00:00Z'))).toBe('second')
    expect(nextLeagueMatchId(games, new Date('2026-03-29T21:59:59Z'))).toBe('second')
    expect(nextLeagueMatchId(games, new Date('2026-03-29T22:00:00Z'))).toBeUndefined()
  })

  it.each(['00:00', undefined])('uses an unknown start (%s) through the Berlin day, preferring known times', (time) => {
    const unknown = { ...match, time }
    expect(nextLeagueMatchId([unknown, later, next], new Date('2026-12-13T10:00:00Z'))).toBe('second')
    expect(nextLeagueMatchId([unknown, next], new Date('2026-12-13T22:59:59Z'))).toBe('first')
    expect(nextLeagueMatchId([unknown, next], new Date('2026-12-13T23:00:00Z'))).toBe('next')
  })
})
