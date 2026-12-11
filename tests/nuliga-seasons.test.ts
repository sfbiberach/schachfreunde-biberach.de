import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const base = '/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa'
const group = (championship: string, id: number) => `${base}/groupPage?championship=${encodeURIComponent(championship)}&group=${id}`
const entry = (title: string, href: string) => `<tr><td>${title}</td><td><a href="${href}">Liga</a></td></tr>`

describe('nuLiga season discovery', () => {
  beforeEach(() => {
    vi.stubGlobal('defineCachedFunction', (fn: unknown) => fn)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('distinguishes adult and youth teams sharing the same number', async () => {
    const { parseCurrentClubTeams } = await import('../server/utils/league/discoverSeasons')
    const html = `<table>
      ${entry('Mannschaft 1', group('WÜ 27/28', 82))}
      ${entry('Jugend U20 1', group('Unterland Jugend 27/28', 83))}
      ${entry('Mannschaft 2', 'https://other.invalid/groupPage?group=19')}
      ${entry('Mannschaft 3', group('WÜ Pokal 27/28', 84))}
    </table>`
    expect(parseCurrentClubTeams(html)).toMatchObject([
      { kind: 'adult', source: { teamName: 'SF HN-Biberach 1', season: '2027/28' } },
      { kind: 'youth', source: { teamName: 'SF HN-Biberach 1', season: '2027/28' } },
    ])
  })

  it('takes season options from the index without loading any league or team pages', async () => {
    const { parseLeagueArchive } = await import('../server/utils/league/discoverSeasons')
    const link = (championship: string) => `<a href="${base}/leaguePage?championship=${encodeURIComponent(championship)}">Archiv</a>`
    expect(parseLeagueArchive(`<table class="matrix"><tr><td>
      ${link('WÜ 24/25')}${link('WÜ 24/25')}${link('Unterland Jugend 25/26')}${link('WÜ Pokal 25/26')}${link('Ostalb 24/25')}
    </td></tr></table>`)).toEqual({
      '2024/25': { adult: [`https://svw-schach.liga.nu${base}/leaguePage?championship=W%C3%9C%2024%2F25`], youth: [] },
      '2025/26': { adult: [], youth: [`https://svw-schach.liga.nu${base}/leaguePage?championship=Unterland%20Jugend%2025%2F26`] },
    })
  })

  it('finds the requested club team group in one selected season and omits the cup', async () => {
    const { parseClubSeasonMeetings } = await import('../server/utils/league/discoverSeasons')
    const row = (championship: string, id: number, club = '11740') => `<tr>${'<td></td>'.repeat(6)}<td>OL WÜ</td><td>SF HN-Biberach 1</td><td>Gast 1</td><td><a title="Spielbericht" href="${base}/clubMeetingReport?championship=${encodeURIComponent(championship)}&group=${id}&club=${club}">4:4</a></td></tr>`
    const { links } = parseClubSeasonMeetings(`<table class="result-set">
      ${row('WÜ 25/26', 4211)}${row('WÜ 25/26', 4211)}${row('WÜ Jugend 25/26', 4236)}${row('WÜ Pokal 25/26', 4272)}${row('WÜ 25/26', 999, '999')}
    </table>`, '2025/26', 'SF HN-Biberach 1', 'adult')
    expect(links).toHaveLength(1)
    expect(new URL(links[0]!.groupUrl).searchParams.get('group')).toBe('4211')
  })
})
