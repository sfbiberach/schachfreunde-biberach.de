import { describe, expect, it } from 'vitest'
import { splitLeagueScore } from '../app/utils/league'

describe('splitLeagueScore', () => {
  it.each([
    ['4,0:4,0', { home: '4,0', away: '4,0' }],
    ['  3,5 : 4,5  ', { home: '3,5', away: '4,5' }],
    ['5.5:2.5', { home: '5.5', away: '2.5' }],
    ['0:8', { home: '0', away: '8' }],
  ])('keeps the home and away scores in order for %s', (result, expected) => {
    expect(splitLeagueScore(result)).toEqual(expected)
  })

  it.each([undefined, '', 'verlegt', '4:?', '4:4:0', '5w:3', ':0'])('does not infer incomplete scores from %s', (result) => {
    expect(splitLeagueScore(result)).toBeNull()
  })
})
