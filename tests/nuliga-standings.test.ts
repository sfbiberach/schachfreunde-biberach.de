import type { LeagueSource } from '../shared/types/league'
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchNuLigaTeam } from '../server/utils/league/fetchNuLiga'
import { parseNuLigaGroupPage } from '../server/utils/league/parseNuLiga'

const base = 'https://svw-schach.liga.nu/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa'
const source: LeagueSource = {
  provider: 'nuliga',
  season: '2025/26',
  groupUrl: `${base}/groupPage?championship=W%C3%9C+25%2F26&group=4211`,
  teamName: 'SF HN-Biberach 1',
}
const portraitUrl = `${base}/teamPortrait?teamtable=101&group=4211`
const group = `<h1>Württemberg 2025/26<br>Oberliga<br>Tabelle und Spielplan</h1>
  <table class="cross-table">
    <tr><th></th><th>Rang</th><th>Mannschaft</th><th>1</th><th>2</th><th>Sp</th><th>MP</th><th>BP</th></tr>
    <tr><td></td><td>1</td><td>Gast 1</td><td>**</td><td>4</td><td>3</td><td>4</td><td>11,0</td></tr>
    <tr><td></td><td>2</td><td><a title="Mannschaftsportrait" href="${portraitUrl}">SF HN-Biberach 1</a></td>
      <td>4</td><td>**</td><td>3</td><td>4</td><td>13,5</td></tr>
  </table>
  <table><tr><th>Heimmannschaft</th><th>Gastmannschaft</th></tr></table>`

describe('official nuLiga standings', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps official order even when a points sort would differ, including ties and zeros', () => {
    const { standings } = parseNuLigaGroupPage(group, source)
    expect(standings).toEqual([
      { rank: '1', teamName: 'Gast 1', played: '3', matchPoints: '4', boardPoints: '11,0' },
      { rank: '2', teamName: source.teamName, played: '3', matchPoints: '4', boardPoints: '13,5' },
    ])
    const tied = group.replace('<td>2</td>', '<td>1</td>').replace('<td>3</td><td>4</td><td>11,0</td>', '<td>0</td><td>0</td><td>0,0</td>')
    expect(parseNuLigaGroupPage(tied, source).standings?.map(row => [row.rank, row.boardPoints])).toEqual([['1', '0,0'], ['1', '13,5']])
  })

  it.each([
    ['another season', group.replace('2025/26', '2026/27')],
    ['an incomplete matrix', group.replace('<th>2</th>', '<th>2</th><th>3</th>').replaceAll('<tr><td>', '<tr><td></td><td>')],
    ['missing points', group.replace('13,5', '')],
    ['an unknown column', group.replace('>BP<', '>Punkte<')],
    ['a duplicate column', group.replace('>BP<', '>MP</th><th>BP<')],
    ['multiple possible tables', group + group],
    ['two rows for this team', group.replace('Gast 1', source.teamName)],
    ['no matching row', `<a title="Mannschaftsportrait" href="${portraitUrl}">${source.teamName}</a>${group.replace(source.teamName, 'Gast 2')}`],
    ['a different team portrait', `<a title="Mannschaftsportrait" href="${portraitUrl}">${source.teamName}</a>${group.replace('teamtable=101', 'teamtable=202')}`],
  ])('omits only the standings for %s', (_, html) => {
    expect(parseNuLigaGroupPage(html, source)).toEqual({ teamUrl: portraitUrl, standings: undefined })
  })

  it('does not reuse a table from a different group with the same team name and season', () => {
    const youth = { ...source, groupUrl: `${base}/groupPage?championship=Unterland+Jugend+25%2F26&group=4236` }
    expect(parseNuLigaGroupPage(group, youth).standings).toBeUndefined()
  })

  it('keeps fixtures and the public lineup when the group has no standings', async () => {
    const fetch = vi.fn(async (url: string) => {
      const name = url === source.groupUrl ? 'nuliga-group.html' : 'nuliga-team.html'
      return new Response(await readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
    })
    vi.stubGlobal('fetch', fetch)
    const snapshot = await fetchNuLigaTeam(source)
    expect(snapshot.standings).toBeUndefined()
    expect(snapshot.matches).toHaveLength(2)
    expect(snapshot.players).toHaveLength(2)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it.each([false, true])('uses the same two upstream calls even with a restricted lineup (%s)', async (restricted) => {
    const team = await readFile(new URL('./fixtures/nuliga-team.html', import.meta.url), 'utf8')
    const fetch = vi.fn(async (url: string) => {
      if (url === source.groupUrl) {
        return new Response(group)
      }
      return new Response(restricted ? team.replace('<body>', '<body><form id="historicalDataForm"></form>') : team)
    })
    vi.stubGlobal('fetch', fetch)
    const snapshot = await fetchNuLigaTeam(source)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([source.groupUrl, portraitUrl])
    expect(snapshot.standings).toHaveLength(2)
    expect(snapshot.matches).toHaveLength(2)
    expect(snapshot.players).toHaveLength(restricted ? 0 : 2)
  })
})
