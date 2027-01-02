import type { LeagueTeamSnapshot } from '../types/league'

// Verified against the six official team PDFs and group rounds on 19 Dec 2026.
// See docs/mannschaftsspielplaene-2026-27.md. Only the published fixtures are
// pinned here. Scores and the number played always come from nuLiga.
const plans = [
  {
    group: '5863',
    teamTable: '1822408',
    name: 'SF HN-Biberach 1',
    championship: 'WÜ 26/27',
    opponents: [
      'SK Schwäbisch Hall 1',
      'Stuttgarter SF 2',
      'SC Böblingen 1',
      'SC Grunbach 1',
      'SK Sontheim/Brenz 1',
      'SG Schwäbisch Gmünd 1',
      'TG Biberach 1',
      'SK Bebenhausen 2',
      'SV Ebersbach 1',
    ],
  },
  {
    group: '5914',
    teamTable: '1822158',
    name: 'SF HN-Biberach 2',
    championship: 'Unterland 26/27',
    opponents: [
      'TSV Willsbach 1',
      'SC Bad Wimpfen 1',
      'SK Schwäbisch Hall 2',
      'Post Schw. Hall 1',
      'SF Schwaigern 2',
      'Heilbronner SV 4',
      'SV Bad Rappenau 1',
      'SC Künzelsau 1',
      'SV Gaildorf/Fichtenberg 1',
    ],
  },
  {
    group: '5874',
    teamTable: '1822290',
    name: 'SF HN-Biberach 3',
    championship: 'Unterland 26/27',
    opponents: [
      'SC Bad Wimpfen 2',
      'SC Widdern 1',
      'SF Schwaigern 3',
      'TSG Öhringen 3',
      'TSG Öhringen 2',
      'SK Schwäbisch Hall 3',
      'SK Lauffen 2',
      'Heilbronner SV 5',
      'SG Böckingen | Leingarten 2',
    ],
  },
  {
    group: '5871',
    teamTable: '1822133',
    name: 'SF HN-Biberach 4',
    championship: 'Unterland 26/27',
    opponents: [
      'SV Gaildorf/Fichtenberg 2',
      'TSV Willsbach 3',
      'TSG Öhringen 4',
      'SF Schwaigern 5',
      'SK Lauffen 3',
    ],
  },
  {
    group: '5946',
    teamTable: '1823908',
    name: 'SF HN-Biberach 1',
    championship: 'WÜ Jugend 26/27',
    opponents: [
      'SK Sontheim/Brenz 1',
      'Spvgg Böblingen 1',
      'VfL Leipheim 1',
      'SK Markdorf 1',
      'SF Göppingen 1',
      'SK Bebenhausen 1',
      'SF Kornwestheim 1',
    ],
  },
  {
    group: '5952',
    teamTable: '1822501',
    name: 'SF HN-Biberach 2',
    championship: 'Unterland Jugend 26/27',
    opponents: [
      'SK Schwäbisch Hall 1',
      'SF Schwaigern 1',
      'SC Künzelsau 1',
      'Heilbronner SV 2',
      'Post Schw. Hall 1',
      'SC Ingersheim 1',
      'SG Besigheim | Freiberg 1',
      'TSG Öhringen 1',
      'SV Marbach 1',
    ],
  },
]

// Legacy KV entries have no completeness flag. A partial response may omit
// fixtures, but must never contradict the reviewed pairing for any round.
export function reviewedScheduleTotal(snapshot: LeagueTeamSnapshot) {
  if (snapshot.season !== '2026/27' || snapshot.completeSchedule !== undefined) {
    return
  }
  const url = URL.parse(snapshot.sourceUrl)
  if (url?.origin !== 'https://svw-schach.liga.nu' || !url.pathname.endsWith('/teamPortrait')) {
    return
  }
  const query = url.searchParams
  const plan = plans.find(item => item.group === query.get('group') && item.teamTable === query.get('teamtable')
    && item.name === snapshot.team.name && (!query.has('championship') || item.championship === query.get('championship')))
  if (!plan || (query.has('pageState') && query.get('pageState') !== 'vorrunde')) {
    return
  }

  const total = plan.opponents.length
  const rounds = new Set<number>()
  for (const game of snapshot.matches) {
    const opponent = game.home === plan.name ? game.away : game.away === plan.name ? game.home : ''
    const round = game.round ? Number(game.round) : plan.opponents.indexOf(opponent) + 1
    if (!Number.isInteger(round) || rounds.has(round) || plan.opponents[round - 1] !== opponent
      || game.date < '2026-07-01' || game.date >= '2027-07-01'
      || !Number.isFinite(Date.parse(game.date)) || new Date(game.date).toISOString().slice(0, 10) !== game.date) {
      return
    }
    rounds.add(round)
  }
  if (snapshot.standings?.some(row => Number(row.played) > total
    || (row.teamName !== plan.name && !plan.opponents.includes(row.teamName)))) {
    return
  }
  return total
}
