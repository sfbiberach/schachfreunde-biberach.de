import { describe, expect, it } from 'vitest'
import { formatLeagueScore, ownScoreSide, splitLeagueScore } from '../app/utils/league'

describe('splitLeagueScore', () => {
  it.each([
    ['4,0:4,0', { home: '4', away: '4' }],
    ['  3,5 : 4,5  ', { home: '3,5', away: '4,5' }],
    ['5.5:2.5', { home: '5,5', away: '2,5' }],
    ['6,0:2,0', { home: '6', away: '2' }],
    ['0.00 : 3.5', { home: '0', away: '3,5' }],
    ['0:8', { home: '0', away: '8' }],
  ])('keeps the home and away scores in order for %s', (result, expected) => {
    expect(splitLeagueScore(result)).toEqual(expected)
    expect(formatLeagueScore(result)).toBe(`${expected.home}:${expected.away}`)
  })

  it.each([undefined, '', 'verlegt', 'NA', '4,0:?', '4:?', '4:4:0', '5w:3', ':0'])('does not infer incomplete scores from %s', (result) => {
    expect(splitLeagueScore(result)).toBeNull()
    expect(formatLeagueScore(result)).toBe(result)
  })
})

describe('ownScoreSide', () => {
  const club = 'SF HN-Biberach 1'
  const youth = 'SF HN-Biberach 2'
  it.each([
    ['SC Grunbach 1', club, '6,0 : 2,0', club, 'away'],
    ['SF HN-Biberach 3', 'TSG Öhringen 3', '5,5:2,5', 'SF HN-Biberach 3', 'home'],
    [club, 'Gast', '4 : 4', club, 'home'],
    ['Gast', youth, '4:0', youth, 'away'],
    [club, 'Gast', undefined, club, undefined],
    [club, 'Gast', '4:?', club, undefined],
    [club, 'Gast', 'NA', club, undefined],
    [club, 'Gast', '3:4:5', club, undefined],
    [club, club, '4:4', club, undefined],
    [club, youth, '4:4', 'SF HN-Biberach', undefined],
  ] as const)('identifies %s – %s (%s) by exact team identity', (home, away, result, own, expected) => {
    expect(ownScoreSide({ home, away, result }, own)).toBe(expected)
  })
})
