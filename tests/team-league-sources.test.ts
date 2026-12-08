import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { readTeamLeagueSources } from '../scripts/team-league-sources'

it('derives league sources for published team routes from current Git content', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'team-league-sources-'))
  const team = (published: boolean, name: string, group: number) => `published: ${published}
title: Team – ${name}
league:
  provider: nuliga
  season: 2026/27
  groupUrl: https://svw-schach.liga.nu/groupPage?group=${group}
  teamName: ${name}
`
  try {
    const adultPath = join(directory, '10.mannschaft-10.md')
    await writeFile(adultPath, `---\n${team(true, 'Mannschaft 10', 100)}---\nPrivate body text\n`)
    await writeFile(join(directory, '2.mannschaft-2.yaml'), team(true, 'Mannschaft 2', 200))
    await writeFile(join(directory, '3.unveroeffentlicht.md'), `---\n${team(false, 'Unveröffentlicht', 300)}---\n`)
    await writeFile(join(directory, '4.ohne-liga.yaml'), 'published: true\n')

    const first = await readTeamLeagueSources(directory)
    expect(Object.keys(first).sort()).toEqual(['/mannschaften/mannschaft-10', '/mannschaften/mannschaft-2'])
    expect(first['/mannschaften/mannschaft-10']).toEqual({
      provider: 'nuliga',
      season: '2026/27',
      groupUrl: 'https://svw-schach.liga.nu/groupPage?group=100',
      teamName: 'Mannschaft 10',
      title: 'Team – Mannschaft 10',
    })

    await writeFile(adultPath, `---\n${team(true, 'Mannschaft 10', 101)}---\n`)
    const updated = await readTeamLeagueSources(directory)
    expect(updated['/mannschaften/mannschaft-10']?.groupUrl).toMatch(/group=101$/)
  }
  finally {
    await rm(directory, { recursive: true, force: true })
  }
})
