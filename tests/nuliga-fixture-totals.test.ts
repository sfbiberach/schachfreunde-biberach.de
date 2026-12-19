import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchNuLigaTeam } from '../server/utils/league/fetchNuLiga'
import { seasonSummary } from '../shared/utils/seasonSummary'

const base = 'https://svw-schach.liga.nu/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa'
const params = 'championship=W%C3%9C+Jugend+25%2F26&group=4211'
const source = {
  provider: 'nuliga' as const,
  season: '2025/26',
  groupUrl: `${base}/groupPage?${params}`,
  teamName: 'SF HN-Biberach 1',
}
const plan = `${source.groupUrl}&displayTyp=vorrunde&displayDetail=`
const portrait = `${base}/teamPortrait?${params}&pageState=vorrunde&teamtable=101`
const group = `<h1>Württemberg Jugend 2025/26</h1>
  <a href="${plan}meetings">Spielplan (Gesamt)</a>
  <a href="${plan}round&round=1">1</a><a href="${plan}round&round=2">2</a>
  <table><tr><th>Rang</th><th>Mannschaft</th><th>Sp</th><th>MP</th><th>BP</th></tr>
    <tr><td>1</td><td><a title="Mannschaftsportrait" href="${portrait}">${source.teamName}</a></td><td>1</td><td>2</td><td>4,5</td></tr>
    <tr><td>2</td><td>Beispielverein 1</td><td>1</td><td>0</td><td>3,5</td></tr>
    <tr><td>3</td><td>Zweiter Beispielverein 1</td><td>0</td><td>0</td><td>0</td></tr>
  </table>`
const team = await readFile(new URL('./fixtures/nuliga-team.html', import.meta.url), 'utf8')

async function summary(groupPage: string, teamPage: string, today = '2025-10-01') {
  const fetch = vi.fn(async (url: string) => new Response(url === source.groupUrl ? groupPage : teamPage))
  vi.stubGlobal('fetch', fetch)
  const snapshot = await fetchNuLigaTeam(source)
  expect(fetch).toHaveBeenCalledTimes(2)
  return seasonSummary(snapshot, today)
}

describe('published nuLiga schedules', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('counts actual games, including scored no-shows and confirmed changes of venue/date', async () => {
    const changed = team.replace('</a></td><td></td>', '</a></td><td>NA</td>').replace('09:30', '09:30 h/v')
    expect(await summary(group, changed)).toMatchObject({ played: 1, totalGames: 2, record: { wins: 1 } })
  })

  it.each([
    ['no full plan', group.replace('Spielplan (Gesamt)', 'Aktuell')],
    ['missing round', group.replace('round=2', 'round=3')],
    ['more rounds', `${group}<a href="${plan}round&round=3">3</a>`],
    ['another phase', `${group}<a href="${plan.replace('vorrunde', 'rueckrunde')}meetings">Spielplan (Gesamt)</a>`],
    ['another portrait phase', group.replace('pageState=vorrunde', 'pageState=rueckrunde')],
    ['another group', group.replace('group=4211', 'group=4567')],
    ['missing opponent', group.replace('Zweiter Beispielverein 1', 'Andere 1')],
    ['different official count', group.replace('<td>1</td><td>2</td>', '<td>2</td><td>2</td>')],
  ])('preserves played without a total for %s', async (_, html) => {
    const result = await summary(html, team)
    expect(result?.played).toBeDefined()
    expect(result?.totalGames).toBeUndefined()
  })

  it.each([
    ['missing date', team.replace('19.10.2025', '')],
    ['wrong season', team.replace('19.10.2025', '19.10.2026')],
    ['unknown date', team.replace('09:30', '09:30 u')],
    ['bye', team.replace('Zweiter Beispielverein 1', 'spielfrei')],
    ['withdrawal', team.replace('</a></td><td></td>', '</a></td><td>ZG</td>')],
    ['cancellation', team.replace('09:30', '09:30 <img alt="abgesagt">')],
    ['unscored absence', team.replace('Zweiter Beispielverein 1</td><td></td><td></td>', 'Zweiter Beispielverein 1</td><td></td><td>NA</td>')],
    ['repeated round', team.replace('<td>2</td><td>12', '<td>1</td><td>12')],
    ['unparsed row', team.replace('</table>\n  <table class="result-set">', '<tr><td>Unbekannt</td></tr></table>\n  <table class="result-set">')],
    ['other team', team.replace('SF HN-Biberach 1</td><td>Zweiter', 'Andere 1</td><td>Zweiter')],
  ])('falls back on %s', async (_, html) => {
    expect((await summary(group, html))?.totalGames).toBeUndefined()
  })

  it('stops showing the total if a cached unscored game has passed', async () => {
    expect((await summary(group, team, '2025-10-20'))?.totalGames).toBeUndefined()
  })
})

describe('reviewed 2026/27 plans with legacy or partial snapshots', () => {
  const today = '2026-12-19'
  const makeSnapshot = (id: string, table: string, name: string, played: number, opponent: string) => ({
    schemaVersion: 1 as const,
    season: '2026/27',
    team: { name },
    sourceUrl: `${base}/teamPortrait?group=${id}&pageState=vorrunde&teamtable=${table}`,
    fetchedAt: '2026-12-18T23:22:00Z',
    players: [],
    standings: [name, opponent].map((teamName, index) => ({
      rank: String(index + 1),
      teamName,
      played: String(played),
      matchPoints: '0',
      boardPoints: '0',
    })),
    matches: [{
      id: 'first',
      round: '1',
      home: name,
      away: opponent,
      date: '2026-09-27',
      status: 'finished' as const,
      result: '2:6',
    }],
  })

  it.each([
    ['5863', '1822408', 1, 4, 9, 'SK Schwäbisch Hall 1'],
    ['5914', '1822158', 2, 3, 9, 'TSV Willsbach 1'],
    ['5874', '1822290', 3, 4, 9, 'SC Bad Wimpfen 2'],
    ['5871', '1822133', 4, 2, 5, 'SV Gaildorf/Fichtenberg 2'],
    ['5946', '1823908', 1, 4, 7, 'SK Sontheim/Brenz 1'],
    ['5952', '1822501', 2, 4, 9, 'SK Schwäbisch Hall 1'],
  ] as const)('keeps the official played count for group %s without inventing missing scores', (id, table, squad, played, totalGames, opponent) => {
    const legacy = makeSnapshot(id, table, `SF HN-Biberach ${squad}`, played, opponent)
    const progress = seasonSummary(legacy, today)
    expect(progress).toMatchObject({ played, totalGames })
    expect(progress?.record).toBeUndefined()
  })

  const legacy = makeSnapshot('5863', '1822408', 'SF HN-Biberach 1', 1, 'SK Schwäbisch Hall 1')
  const first = legacy.matches[0]!
  it('keeps a verified future schedule authoritative', () => {
    expect(seasonSummary(legacy, today)).toMatchObject({ played: 1, totalGames: 9, record: { losses: 1 } })
    expect(seasonSummary({ ...legacy, completeSchedule: true }, today)?.totalGames).toBe(1)
  })

  it.each([
    { completeSchedule: false },
    { season: '2027/28' },
    { sourceUrl: legacy.sourceUrl.replace('5863', '5946') },
    { sourceUrl: legacy.sourceUrl.replace('1822408', '1823908') },
    { sourceUrl: legacy.sourceUrl.replace('vorrunde', 'playoff') },
    { sourceUrl: legacy.sourceUrl.replace('svw-schach.liga.nu', 'example.com') },
    { sourceUrl: `${legacy.sourceUrl}&championship=Unterland` },
    { matches: [{ ...first, away: 'spielfrei' }] },
    { matches: [{ ...first, round: '2' }] },
    { matches: [{ ...first, result: 'abgesagt' }] },
    { matches: [first, { ...first, id: 'again' }] },
    { standings: legacy.standings.map(row => ({ ...row, played: '10' })) },
    { standings: legacy.standings.map(row => ({ ...row, matchPoints: '2' })) },
  ])('does not cover up conflicting data (%#)', (change) => {
    expect(seasonSummary({ ...legacy, ...change }, today)?.totalGames).toBeUndefined()
  })

  it('preserves an explicit cancellation even without a published round index', async () => {
    const html = team.replace('09:30', '09:30 <img alt="abgesagt">')
    const fetch = vi.fn(async (url: string) => new Response(url === source.groupUrl ? group.replace('Spielplan (Gesamt)', 'Aktuell') : html))
    vi.stubGlobal('fetch', fetch)
    try {
      expect((await fetchNuLigaTeam(source)).completeSchedule).toBe(false)
    }
    finally {
      vi.unstubAllGlobals()
    }
  })
})
