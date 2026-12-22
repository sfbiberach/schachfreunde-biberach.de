import type { RequestEvent } from 'nuxt/server'
import type { LeagueSource } from '../../../shared/types/league'
import { load } from 'cheerio/slim'
import { fetchNuLigaHtml } from './fetchNuLiga'

const ORIGIN = 'https://svw-schach.liga.nu'
const BASE = `${ORIGIN}/cgi-bin/WebObjects/nuLigaSCHACHDE.woa/wa`
const CLUB_ID = '11740'
const SEASON = /^20(\d{2})\/(\d{2})$/u
const SHORT = /(?:^|\s)(\d{2})\/(\d{2})$/u
const DAY = 24 * 60 * 60
type TeamKind = 'adult' | 'youth'
interface GroupLink { url: string, label: string }
interface SeasonGroup { source: LeagueSource, kind: TeamKind, label: string }

function absoluteLink(href: string | undefined, action: string) {
  if (!href) {
    return
  }
  const url = new URL(href, BASE)
  return url.origin === ORIGIN && url.pathname === new URL(`${BASE}/${action}`).pathname ? url : undefined
}

function seasonFrom(championship: string) {
  const match = championship.match(SHORT)
  if (match?.[1] && match[2] && Number(match[1]) + 1 === Number(match[2])) {
    return `20${match[1]}/${match[2]}`
  }
}

function kindFrom(championship: string): TeamKind | undefined {
  if (/Pokal|Senioren|U\d{2}/iu.test(championship)) {
    return
  }
  return /Jugend/iu.test(championship) ? 'youth' : 'adult'
}

function sourceFromGroup(group: URL, teamName: string) {
  const championship = group.searchParams.get('championship') ?? ''
  const season = seasonFrom(championship)
  const kind = kindFrom(championship)
  if (!season || !kind || !/^\d+$/u.test(group.searchParams.get('group') ?? '')) {
    return
  }
  return { source: { provider: 'nuliga', season, groupUrl: group.href, teamName } satisfies LeagueSource, kind }
}

export function parseCurrentClubTeams(html: string) {
  const $ = load(html)
  const teams: SeasonGroup[] = []
  $('tr').each((_, row) => {
    const cells = $(row).children('td')
    const name = cells.first().text().trim()
    const number = name.match(/^(?:Mannschaft|Jugend U20)\s+(\d+)$/u)?.[1]
    const link = cells.eq(1).find('a').first()
    const group = absoluteLink(link.attr('href'), 'groupPage')
    if (!number || !group) {
      return
    }
    const candidate = sourceFromGroup(group, `SF HN-Biberach ${number}`)
    if (candidate && candidate.kind === (name.startsWith('Jugend') ? 'youth' : 'adult')) {
      teams.push({ ...candidate, label: link.text().trim() })
    }
  })
  return teams
}

export function parseLeagueArchive(html: string) {
  const $ = load(html)
  const index: Record<string, { adult: string[], youth: string[] }> = {}
  $('table.matrix a').each((_, anchor) => {
    const url = absoluteLink($(anchor).attr('href'), 'leaguePage')
    const championship = url?.searchParams.get('championship') ?? ''
    const season = seasonFrom(championship)
    const kind = kindFrom(championship)
    // The club plays in the Württemberg federation and Unterland district.
    if (!url || !season || !kind || !/^(?:WÜ|Unterland)(?: Jugend)? /u.test(championship)) {
      return
    }
    const entry = index[season] ??= { adult: [], youth: [] }
    if (!entry[kind].includes(url.href)) {
      entry[kind].push(url.href)
    }
  })
  return index
}

export function parseClubSeasonMeetings(html: string, season: string, teamName: string, kind: TeamKind) {
  const $ = load(html)
  const links = new Map<string, LeagueSource>()
  const labels = new Set<string>()
  $('table.result-set tr').each((_, row) => {
    const cells = $(row).children('td')
    if (![cells.eq(7).text().trim(), cells.eq(8).text().trim()].includes(teamName)) {
      return
    }
    const label = cells.eq(6).text().trim()
    if (label && !/pokal|senior/iu.test(label) && (/jugend|^vjl\b|\bbjl\b/iu.test(label) === (kind === 'youth'))) {
      labels.add(label)
    }
    const report = absoluteLink(cells.eq(9).find('a[title="Spielbericht"]').attr('href'), 'clubMeetingReport')
    if (!report || report.searchParams.get('club') !== CLUB_ID) {
      return
    }
    const group = new URL(`${BASE}/groupPage`)
    group.searchParams.set('championship', report.searchParams.get('championship') ?? '')
    group.searchParams.set('group', report.searchParams.get('group') ?? '')
    const item = sourceFromGroup(group, teamName)
    if (item?.kind === kind && item.source.season === season) {
      links.set(group.href, item.source)
    }
  })
  return { links: [...links.values()], labels: [...labels] }
}

export function parseClubSeasonTeamIndex(html: string, season: string) {
  const $ = load(html)
  const teams = { adult: new Set<string>(), youth: new Set<string>() }
  const start = Number(season.slice(0, 4))
  let matchDate = ''
  $('table.result-set tr').each((_, row) => {
    const cells = $(row).children('td')
    const date = cells.eq(1).text().trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/u)
    if (date) {
      matchDate = `${date[3]}-${date[2]}-${date[1]}`
    }
    if (matchDate < `${start}-07-01` || matchDate >= `${start + 1}-07-01`) {
      return
    }
    const label = cells.eq(6).text().trim()
    const result = cells.eq(9).text().trim()
    // Count only public league results belonging to this club, not cup entries or empty rows.
    if (!/^(?:\d+(?:[,.]\d+)?|[+-])\s*:\s*(?:\d+(?:[,.]\d+)?|[+-])$/u.test(result) || !label || /pokal|senior/iu.test(label) || !cells.eq(7).text().trim() || !cells.eq(8).text().trim()) {
      return
    }

    const youth = /jugend|^vjl\b|\bbjl\b/iu.test(label)
    const adult = /liga|klasse|^(?:OL|VL|LL|BL|KL|KK|[A-D]K)\b/iu.test(label)
    if (!youth && !adult) {
      return
    }

    for (const cell of [cells.eq(7), cells.eq(8)]) {
      const team = cell.text().trim()
      if (/^SF HN-Biberach \d+$/u.test(team)) {
        teams[youth ? 'youth' : 'adult'].add(team)
      }
    }
  })
  return { adult: [...teams.adult], youth: [...teams.youth] }
}

function groupsFromRegion(html: string) {
  const $ = load(html)
  const result = new Map<string, GroupLink>()
  $('a').each((_, anchor) => {
    const url = absoluteLink($(anchor).attr('href'), 'groupPage')
    if (url) {
      result.set(url.href, { url: url.href, label: $(anchor).text().trim() })
    }
  })
  return [...result.values()]
}

function groupWeight(group: GroupLink, labels: string[]) {
  const long: Record<string, string> = {
    OL: 'oberliga',
    VL: 'verbandsliga',
    LL: 'landesliga',
    BL: 'bezirksliga',
    KL: 'kreisliga',
    KK: 'kreisklasse',
    AK: 'a-klasse',
    BK: 'b-klasse',
    CK: 'c-klasse',
    VJL: 'verbandsjugendliga',
  }
  const name = group.label.toLowerCase()
  return labels.some((label) => {
    const first = label.split(/\s/u)[0] ?? ''
    return first && name.startsWith(long[first] ?? first.toLowerCase())
  })
    ? 0
    : 1
}

const loadCurrent = defineCachedFunction(
  async (_event: RequestEvent) => {
    const teams = parseCurrentClubTeams(await fetchNuLigaHtml(`${BASE}/clubTeams?club=${CLUB_ID}`))
    if (teams.length === 0) {
      throw new Error('Empty nuLiga club directory')
    }
    return teams
  },
  { name: 'nuliga-club-teams', maxAge: 6 * 60 * 60, swr: true, getKey: () => CLUB_ID },
)

const loadArchive = defineCachedFunction(
  async (_event: RequestEvent) => {
    const seasons = parseLeagueArchive(await fetchNuLigaHtml(`${BASE}/championshipArchive?federation=LVC+W%C3%BCrttemberg`))
    if (!Object.keys(seasons).length) {
      throw new Error('Empty nuLiga season directory')
    }
    return seasons
  },
  { name: 'nuliga-season-directory', maxAge: DAY, swr: true, getKey: () => CLUB_ID },
)

const loadSeasonMeetings = defineCachedFunction(
  async (_event: RequestEvent, season: string) => {
    const start = Number(season.slice(0, 4))
    const url = new URL(`${BASE}/clubMeetings`)
    url.search = new URLSearchParams({
      club: CLUB_ID,
      searchType: '1',
      searchTimeRangeFrom: `01.07.${start}`,
      searchTimeRangeTo: `30.06.${start + 1}`,
      searchMeetings: 'Suchen',
    }).toString()
    return fetchNuLigaHtml(url.href)
  },
  { name: 'nuliga-club-season-meetings', maxAge: 7 * DAY, swr: true, getKey: (_event, season) => season.replace('/', '-') },
)

function teamKind(source: LeagueSource): TeamKind {
  return kindFrom(new URL(source.groupUrl).searchParams.get('championship') ?? '') ?? 'adult'
}

const loadClubSeasonIndex = defineCachedFunction(
  async (event: RequestEvent) => {
    const archive = await loadArchive(event)
    const seasons = Object.keys(archive).sort().reverse()
    const catalogue: Record<string, ReturnType<typeof parseClubSeasonTeamIndex>> = {}
    let partial = false
    // One listing per season for the entire club. Do not fetch any team portrait here.
    for (let offset = 0; offset < seasons.length; offset += 3) {
      const batch = await Promise.allSettled(seasons.slice(offset, offset + 3).map(async season =>
        [season, parseClubSeasonTeamIndex(await loadSeasonMeetings(event, season), season)] as const,
      ))
      for (const result of batch) {
        if (result.status === 'rejected') {
          partial = true
          console.warn('[season meetings]', result.reason)
          continue
        }
        const [season, teams] = result.value
        catalogue[season] = teams
      }
    }
    return { catalogue, partial }
  },
  {
    name: 'nuliga-club-season-index-v2',
    maxAge: DAY,
    swr: true,
    // Back off briefly on outages. Keep successful per-season listings in their own cache.
    getMaxAge: entry => entry.value?.partial ? { maxAge: 300, staleMaxAge: 0 } : undefined,
    getKey: () => CLUB_ID,
  },
)

export async function listAvailableLeagueSeasons(event: RequestEvent, source: LeagueSource) {
  const { catalogue, partial } = await loadClubSeasonIndex(event)
  const kind = teamKind(source)
  const seasons = Object.keys(catalogue).filter(season => catalogue[season]?.[kind].includes(source.teamName))
  return { seasons, partial }
}

export async function currentLeagueSource(event: RequestEvent, fallback: LeagueSource) {
  try {
    const candidates = (await loadCurrent(event)).filter(team => team.kind === teamKind(fallback) && team.source.teamName === fallback.teamName)
    return candidates.sort((a, b) => b.source.season.localeCompare(a.source.season))[0]?.source ?? fallback
  }
  catch {
    return fallback
  }
}

export function isLeagueSeason(value: string) {
  const match = value.match(SEASON)
  return !!match?.[1] && !!match[2] && Number(match[1]) + 1 === Number(match[2])
}

const loadHistorical = defineCachedFunction(
  async (event: RequestEvent, teamName: string, kind: TeamKind, season: string): Promise<LeagueSource | null> => {
    const divisions = (await loadArchive(event))[season]?.[kind]
    if (!divisions?.length) {
      return null
    }
    const meetings = parseClubSeasonMeetings(await loadSeasonMeetings(event, season), season, teamName, kind)
    if (meetings.links.length === 1) {
      return meetings.links[0] ?? null
    }
    if (meetings.links.length > 1) {
      // Do not guess between two registrations of the same squad.
      return null
    }

    // Some migrated results have no report links. Search only the selected season's eligible directories.
    const groups = (await Promise.all(divisions.map(async url => groupsFromRegion(await fetchNuLigaHtml(url))))).flat().filter((group) => {
      const scope = new URL(group.url).searchParams.get('championship') ?? ''
      return seasonFrom(scope) === season && kindFrom(scope) === kind
    })
    const ranked = [0, 1].map(weight => groups.filter(group => groupWeight(group, meetings.labels) === weight))
    for (const tier of ranked) {
      const matched = new Map<string, LeagueSource>()
      for (let offset = 0; offset < tier.length; offset += 3) {
        const candidates = await Promise.all(tier.slice(offset, offset + 3).map(async (group) => {
          const html = await fetchNuLigaHtml(group.url)
          try {
            const source: LeagueSource = { provider: 'nuliga', season, teamName, groupUrl: group.url }
            resolveNuLigaTeamUrl(html, source)
            return source
          }
          catch {
            return null
          }
        }))
        for (const candidate of candidates) {
          if (candidate) {
            matched.set(candidate.groupUrl, candidate)
          }
        }
      }
      if (matched.size) {
        return matched.size === 1 ? [...matched.values()][0] ?? null : null
      }
    }
    return null
  },
  { name: 'nuliga-archived-team-discovery', maxAge: DAY, swr: true, getKey: (_event, name, kind, season) => `${season.replace('/', '-')}-${kind}-${name.replace(/\s+/gu, '-')}` },
)

export function historicalLeagueSource(event: RequestEvent, source: LeagueSource, season: string) {
  return loadHistorical(event, source.teamName, teamKind(source), season)
}
