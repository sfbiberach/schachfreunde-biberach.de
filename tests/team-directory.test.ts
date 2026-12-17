import { describe, expect, it } from 'vitest'
import { compareTeamStems } from '../app/utils/compareTeamStems'

describe('team directory', () => {
  it('uses numeric filename prefixes independently of public paths and names', () => {
    const teams = [
      { stem: 'mannschaften/10.a', path: '/liga/a' },
      { stem: 'mannschaften/2.z', path: '/liga/z' },
      { stem: 'mannschaften/ohne-nummer', path: '/liga/ohne-nummer' },
    ]
    expect(teams.sort(compareTeamStems).map(team => team.path)).toEqual([
      '/liga/z',
      '/liga/a',
      '/liga/ohne-nummer',
    ])
    teams[1]!.stem = 'mannschaften/1.a'
    expect(teams.sort(compareTeamStems)[0]?.path).toBe('/liga/a')
  })
})
