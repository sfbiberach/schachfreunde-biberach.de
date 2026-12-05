import { describe, expect, it } from 'vitest'
import { compareTeamStems } from '../app/utils/compareTeamStems'

describe('team directory', () => {
  it('uses numeric filename prefixes independently of public paths and names', () => {
    const teams = [
      { stem: 'mannschaften/10.a', path: '/mannschaften/a' },
      { stem: 'mannschaften/2.z', path: '/mannschaften/z' },
      { stem: 'mannschaften/ohne-nummer', path: '/mannschaften/ohne-nummer' },
    ]
    expect(teams.sort(compareTeamStems).map(team => team.path)).toEqual([
      '/mannschaften/z',
      '/mannschaften/a',
      '/mannschaften/ohne-nummer',
    ])
    teams[1]!.stem = 'mannschaften/1.a'
    expect(teams.sort(compareTeamStems)[0]?.path).toBe('/mannschaften/a')
  })
})
