import { expect, it } from 'vitest'
import { findNextTournament } from '../app/utils/findNextTournament'

it('picks the earliest upcoming event without mutating the directory', () => {
  const events = [
    { path: '/later', date: '2027-04-13' },
    { path: '/undated' },
    { path: '/closed', date: '2026-12-04' },
    { path: '/today', date: '2026-12-05' },
  ]
  expect(findNextTournament(events, '2026-12-05')?.path).toBe('/today')
  expect(findNextTournament(events, '2026-12-06')?.path).toBe('/later')
  expect(findNextTournament(events, '2027-04-14')).toBeUndefined()
  expect(events.map(event => event.path)).toEqual(['/later', '/undated', '/closed', '/today'])
})
