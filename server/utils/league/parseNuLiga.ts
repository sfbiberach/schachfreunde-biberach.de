import type { LeagueMatch, LeaguePlayer, LeagueSource, LeagueTeamSnapshot } from '../../../shared/types/league'
import { load } from 'cheerio/slim'
import { leagueStandingsSchema, leagueTeamSnapshotSchema } from './schemas'

const NULIGA_ORIGIN = 'https://svw-schach.liga.nu'
type Document = ReturnType<typeof load>

function normalizeText(value: string) {
  return value.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim()
}

function parseInteger(value: string) {
  const normalized = normalizeText(value)
  return /^\d+$/.test(normalized) ? Number.parseInt(normalized, 10) : undefined
}

function parseDate(value: string) {
  const match = normalizeText(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
  if (!match) {
    throw new Error(`Unexpected nuLiga date: ${value}`)
  }

  return `${match[3]}-${match[2]}-${match[1]}`
}

function absoluteNuLigaUrl(href: string, baseUrl: string) {
  const url = new URL(href, baseUrl)
  if (url.origin !== NULIGA_ORIGIN) {
    throw new Error(`Unexpected nuLiga origin: ${url.origin}`)
  }

  return url.toString()
}

function extractMeetingId(reportUrl: string | undefined, match: Omit<LeagueMatch, 'id'>) {
  if (reportUrl) {
    const meeting = new URL(reportUrl).searchParams.get('meeting')
    if (meeting) {
      return meeting
    }
  }

  return [match.date, match.home, match.away].join(':')
}

function findMatchTable($: Document) {
  return $('table.result-set').filter((_, table) => {
    const headings = normalizeText($(table).find('th').text())
    return headings.includes('Heimmannschaft') && headings.includes('Gastmannschaft')
  }).first()
}

function parseMatches($: Document, sourceUrl: string): LeagueMatch[] {
  const table = findMatchTable($)
  if (!table.length) {
    throw new Error('nuLiga match table not found')
  }

  const matches: LeagueMatch[] = []
  table.find('tr').each((_, row) => {
    if ($(row).find('th').length) {
      return
    }

    const cells = $(row).find('td')
    if (cells.length < 9) {
      return
    }

    const dateText = normalizeText(cells.eq(1).text())
    const home = normalizeText(cells.eq(6).text())
    const away = normalizeText(cells.eq(7).text())
    if (!dateText || !home || !away) {
      return
    }

    const listedTime = normalizeText(cells.eq(2).text()).match(/^\d{2}:\d{2}/)?.[0]
    // Imported nuLiga seasons use midnight as a placeholder for unknown kickoff times.
    const time = listedTime === '00:00' ? undefined : listedTime
    const round = normalizeText(cells.eq(4).text()) || undefined
    // An explicit cancellation may be an icon next to the kickoff instead
    // of text in the result cell. Preserve it like a written cancellation.
    const result = normalizeText(cells.eq(8).text())
      || (cells.find('[alt="abgesagt" i], [title="abgesagt" i]').length ? 'Abgesagt' : undefined)
    const reportHref = cells.eq(8).find('a[title="Spielbericht"]').attr('href')
    const reportUrl = reportHref ? absoluteNuLigaUrl(reportHref, sourceUrl) : undefined
    const partial: Omit<LeagueMatch, 'id'> = {
      date: parseDate(dateText),
      time,
      round,
      home,
      away,
      status: result ? 'finished' : 'scheduled',
      result,
      reportUrl,
    }

    matches.push({
      id: extractMeetingId(reportUrl, partial),
      ...partial,
    })
  })

  return matches
}

function findPlayerTable($: Document) {
  return $('table.result-set').filter((_, table) => {
    const text = normalizeText($(table).text())
    return text.includes('Stammspieler') && text.includes('Mitgliedsnummer')
  }).first()
}

function parsePlayers($: Document): LeaguePlayer[] {
  const table = findPlayerTable($)
  if (!table.length) {
    throw new Error('nuLiga player table not found')
  }

  const players: LeaguePlayer[] = []
  let role: LeaguePlayer['role'] = 'starter'

  table.find('tr').each((_, row) => {
    const section = normalizeText($(row).find('b').text())
    if (section === 'Stammspieler') {
      role = 'starter'
      return
    }
    if (section === 'Ersatzspieler') {
      role = 'reserve'
      return
    }
    if ($(row).find('th').length) {
      return
    }

    const cells = $(row).find('td')
    if (cells.length !== 6) {
      return
    }

    const board = normalizeText(cells.eq(0).text())
    const name = normalizeText(cells.eq(1).text())
    if (!board || !name) {
      return
    }

    players.push({
      board,
      name,
      rating: parseInteger(cells.eq(3).text()),
      role,
      appearances: parseInteger(cells.eq(4).text()),
      boardPoints: normalizeText(cells.eq(5).text()) || undefined,
    })
  })

  return players
}

function parseCompetition($: Document) {
  const headingHtml = $('h1').first().html()
  if (!headingHtml) {
    return undefined
  }

  const lines = headingHtml
    .split(/<br\s*\/?>/i)
    .map(line => normalizeText(load(line).text()))
    .filter(Boolean)

  return lines.at(1)
}

function teamPortraitLink($: Document, source: LeagueSource) {
  const groupUrl = new URL(source.groupUrl)
  if (groupUrl.origin !== NULIGA_ORIGIN) {
    throw new Error(`Unexpected nuLiga origin: ${groupUrl.origin}`)
  }

  const link = $('a[title="Mannschaftsportrait"]').filter((_, element) => {
    return normalizeText($(element).text()) === source.teamName
  }).first()
  const href = link.attr('href')
  if (!href) {
    throw new Error(`nuLiga team not found in group: ${source.teamName}`)
  }

  return href
}

export function resolveNuLigaTeamUrl(groupHtml: string, source: LeagueSource) {
  return absoluteNuLigaUrl(teamPortraitLink(load(groupHtml), source), source.groupUrl)
}

function parseStandings($: Document, source: LeagueSource, portrait: string) {
  const group = new URL(portrait, source.groupUrl).searchParams.get('group')
  const season = $('h1').first().text().match(/20\d{2}\/\d{2}/u)?.[0]
  if (season !== source.season || (group && group !== new URL(source.groupUrl).searchParams.get('group'))) {
    return
  }

  // The number of head-to-head columns varies by division. Read only the official totals.
  const columns = ['Rang', 'Mannschaft', 'Sp', 'MP', 'BP']
  const headers = $('tr').filter((_, row) => {
    const values = $(row).children('th, td').map((_, cell) => normalizeText($(cell).text())).get()
    return columns.every(label => values.includes(label) && values.indexOf(label) === values.lastIndexOf(label))
  })
  if (headers.length !== 1) {
    return
  }
  const labels = headers.children('th, td').map((_, cell) => normalizeText($(cell).text())).get()
  const teamIndex = labels.indexOf('Mannschaft')
  const rows = []
  for (const row of headers.closest('table').find('tr').not(headers).toArray()) {
    const cells = $(row).children('td, th')
    if (cells.length !== labels.length) {
      return
    }
    const value = (label: string) => normalizeText(cells.eq(labels.indexOf(label)).text())
    const teamName = value('Mannschaft')
    if (teamName === source.teamName && cells.eq(teamIndex).find('a[title="Mannschaftsportrait"]').attr('href') !== portrait) {
      return
    }

    rows.push({ rank: value('Rang'), teamName, played: value('Sp'), matchPoints: value('MP'), boardPoints: value('BP') })
  }

  const names = new Set(rows.map(row => row.teamName))
  const matrixSize = labels.filter(label => /^\d+$/u.test(label)).length
  if (names.size !== rows.length || !names.has(source.teamName) || (matrixSize && matrixSize !== rows.length)) {
    return
  }
  // A partial table must never make a valid fixture list or team portrait unavailable.
  return leagueStandingsSchema.safeParse(rows).data
}

// Only accept a single published phase with a complete round index. The
// number of teams or the last fixture shown alone cannot establish a total.
function publishedRounds($: Document, source: LeagueSource, teamUrl: string) {
  const group = new URL(source.groupUrl)
  const portrait = new URL(teamUrl)
  const sameGroup = (url: URL) => url.origin === group.origin
    && ['group', 'championship'].every(key => group.searchParams.has(key) && url.searchParams.get(key) === group.searchParams.get(key))
  if (!sameGroup(portrait) || portrait.searchParams.get('pageState') !== 'vorrunde') {
    return
  }
  let plans = 0
  const rounds = new Set<string>()
  for (const link of $('a[href*="displayDetail"]').toArray()) {
    const url = URL.parse($(link).attr('href')!, group)
    if (!url || url.pathname !== group.pathname) {
      continue
    }
    const detail = url.searchParams.get('displayDetail')
    if (detail !== 'round' && detail !== 'meetings') {
      continue
    }
    if (!sameGroup(url) || url.searchParams.get('displayTyp') !== 'vorrunde') {
      return null
    }
    const label = normalizeText($(link).text())
    if (detail === 'meetings') {
      if (label !== 'Spielplan (Gesamt)') {
        return
      }
      plans++
    }
    else if (url.searchParams.get('round') === label && /^[1-9]\d*$/u.test(label)) {
      rounds.add(label)
    }
    else {
      return
    }
  }
  if (plans === 1 && rounds.size && [...rounds].every(round => Number(round) <= rounds.size)) {
    return rounds
  }
}

// Preserve disqualifying source markers that the compact match rows omit.
// They must still veto a reviewed plan when the round index is missing.
function hasScheduleConflict($: Document) {
  return findMatchTable($).find('tr').toArray().some((row) => {
    const cells = $(row).find('td')
    if (cells.length < 9) {
      return false
    }
    const annotations = cells.find('[title], [alt]').map((_, tag) => [$(tag).attr('title'), $(tag).attr('alt')]).get().join(' ')
    if (/spielfrei|zurückgezogen|rückzug|abgesagt|annulliert|ausgefallen|verschoben|gestrichen|unbekannte[nr]? termin|\bZ[HG]\b/iu.test(`${cells.text()} ${annotations}`)) {
      return true
    }
    const marker = normalizeText(cells.eq(2).text()).replace(/^\d{2}:\d{2}/u, '').trim()
    const flags = cells.slice(9).map((_, cell) => normalizeText($(cell).text())).get().filter(Boolean)
    // v/h/t confirm a new date, venue or home side. Unknown dates (u),
    // withdrawals (ZH/ZG) and unscored no-shows are not confirmed games.
    return (!!marker && !/^[vht](?:\/[vht])*$/u.test(marker))
      || flags.some(flag => !normalizeText(cells.eq(8).text()) || !/^(?:N[AHG2]|W[HG2]|U)$/u.test(flag))
  })
}

function hasFullSchedule($: Document, snapshot: LeagueTeamSnapshot, group: ReturnType<typeof parseNuLigaGroupPage>) {
  const { rounds, standings } = group
  const { matches, team, season } = snapshot
  if (!rounds || !standings || matches.length !== rounds.size
    || !$('h1').first().text().includes(season) || new Set(matches.map(game => game.id)).size !== matches.length) {
    return false
  }

  // Require a real fixture for each round and every named opponent exactly
  // once. Byes, withdrawals, split schedules and partial publications fall back.
  const remaining = new Set(rounds)
  const opponents = new Set(standings.map(row => row.teamName))
  opponents.delete(team.name)
  const year = Number(season.slice(0, 4))
  const table = findMatchTable($)
  const rows = table.find('tr').filter((_, row) => !$(row).find('th').length && !!normalizeText($(row).text())).toArray()
  return rows.length === matches.length && matches.every((game) => {
    const opponent = game.home === team.name ? game.away : game.away === team.name ? game.home : ''
    return !!game.round && remaining.delete(game.round) && opponents.delete(opponent)
      && game.date >= `${year}-07-01` && game.date < `${year + 1}-07-01`
      && Number.isFinite(Date.parse(game.date)) && new Date(game.date).toISOString().slice(0, 10) === game.date
  }) && !opponents.size
}

export function parseNuLigaGroupPage(groupHtml: string, source: LeagueSource) {
  const $ = load(groupHtml)
  const portrait = teamPortraitLink($, source)
  const teamUrl = absoluteNuLigaUrl(portrait, source.groupUrl)
  return {
    teamUrl,
    rounds: publishedRounds($, source, teamUrl),
    standings: parseStandings($, source, portrait),
  }
}

export function verifyNuLigaClub(teamHtml: string, clubId: string) {
  const $ = load(teamHtml)
  const club = $('tr').filter((_, row) => $(row).children('td').first().text().trim() === 'Verein').find('a[href*="clubInfoDisplay?"]').first().attr('href')
  return club ? new URL(club, NULIGA_ORIGIN).searchParams.get('club') === clubId : false
}

export function parseNuLigaTeamPage(
  teamHtml: string,
  source: LeagueSource,
  portrait: string | ReturnType<typeof parseNuLigaGroupPage>,
  fetchedAt = new Date().toISOString(),
): LeagueTeamSnapshot {
  const sourceUrl = typeof portrait === 'string' ? portrait : portrait.teamUrl
  const $ = load(teamHtml)
  const lineupRestricted = $('#historicalDataForm').length > 0
  const players = lineupRestricted ? [] : parsePlayers($)
  if (!lineupRestricted && !players.length) {
    throw new Error('nuLiga lineup not found')
  }
  const snapshot: LeagueTeamSnapshot = {
    schemaVersion: 1,
    sourceUrl,
    fetchedAt,
    season: source.season,
    team: {
      name: source.teamName,
      competition: parseCompetition($),
    },
    players,
    ...(lineupRestricted && { lineupRestricted }),
    matches: parseMatches($, sourceUrl),
  }

  if (typeof portrait !== 'string') {
    if (portrait.rounds === null || hasScheduleConflict($)) {
      snapshot.completeSchedule = false
    }
    else if (hasFullSchedule($, snapshot, portrait)) {
      snapshot.completeSchedule = true
    }
  }
  return leagueTeamSnapshotSchema.parse(snapshot)
}
