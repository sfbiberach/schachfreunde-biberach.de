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

export async function listArchivedLeagueSeasons(event: RequestEvent, source: LeagueSource) {
  const index = await loadArchive(event)
  return Object.keys(index).filter(season => index[season]?.[teamKind(source)].length).sort().reverse()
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
