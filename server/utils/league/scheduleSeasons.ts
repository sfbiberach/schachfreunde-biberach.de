import type { RequestEvent } from 'nuxt/server'
import type { LeagueDirectoryEntry, LeagueSource } from '../../../shared/types/league'
import type { ClubPulseTeamInput } from '../clubPulse'
import { berlinLeagueTime, currentLeagueSeason } from '../../../shared/constants/league'
import { clubSchedule, directoryFixtures } from '../clubPulse'
import { historicalLeagueSource, isLeagueSeason, listAvailableLeagueSeasons } from './discoverSeasons'
import { getCachedLeagueTeam, readLeaguePositions } from './fetchNuLiga'
import { readSeasonAvailability } from './seasonAvailability'
import { seasonSummary } from './seasonSummary'

type Sources = Record<string, LeagueSource & { title: string }>

export async function teamSeasonDirectory(event: RequestEvent, slug: string, source: LeagueSource) {
  const [verified, available] = await Promise.all([
    readSeasonAvailability(slug),
    listAvailableLeagueSeasons(event, source).catch((error: unknown) => {
      console.warn('[season catalogue]', error)
      return { seasons: [], partial: true }
    }),
  ])
  const confirmed = Object.keys(verified).filter(season => verified[season] === 'available')
  const seasons = [...new Set([...confirmed, ...available.seasons])].filter(season => verified[season] !== 'unavailable').sort().reverse()
  return { seasons, partial: available.partial }
}

export function clubSeasonDirectory(event: RequestEvent, sources: Sources) {
  // The season index is cached by club, not by squad. Only the eligibility
  // checks differ (including historical gaps known for individual teams).
  return Promise.all(Object.entries(sources).map(async ([path, source]) => {
    const directory = await teamSeasonDirectory(event, path.split('/').at(-1)!, source)
    return { path, source, ...directory }
  }))
}

async function readCurrentSeason(event: RequestEvent | undefined, sources: Sources) {
  const teams: ClubPulseTeamInput[] = []
  const positions = await readLeaguePositions(sources, Date.now(), (path, snapshot, historyOnly) => {
    teams.push({ path, title: sources[path]!.title, snapshot, historyOnly })
  }, event)
  const now = Date.now()
  const today = berlinLeagueTime(now).date
  const schedule = clubSchedule(teams, today, now, Object.keys(sources).length)
  return { positions, teams, schedule, today, season: currentLeagueSeason(now) }
}

export async function directoryPreview(sources: Sources, event?: RequestEvent) {
  // A direct visit shares the schedule's bounded refresh, including its retry cooldown.
  const { positions, teams, schedule, today, season } = await readCurrentSeason(event, sources)
  const entries: Record<string, LeagueDirectoryEntry> = {}
  for (const { path, snapshot } of teams) {
    const position = positions[path]
    if (position) {
      entries[path] = { ...position, summary: seasonSummary(snapshot, today) }
    }
  }
  const games = directoryFixtures(schedule.weeks().weeks.flatMap(week => week.fixtures ?? []), today)
  return { positions: entries, games, season }
}

export async function currentSchedule(event: RequestEvent | undefined, sources: Sources) {
  const { positions, teams, schedule, season } = await readCurrentSeason(event, sources)
  // A fresh portrait with no fixtures is valid. Neither ranks nor weekly byes
  // tell us whether we received all the season's sources.
  const available = new Set(teams.filter(team => !team.historyOnly).map(team => team.path))
  const unavailableTeams = Object.keys(sources).filter(path => sources[path]!.season === season && !available.has(path))
  return { positions, schedule: { ...schedule.weeks(), incomplete: unavailableTeams.length > 0, unavailableTeams } }
}

export async function archivedSchedule(event: RequestEvent, sources: Sources, season: unknown) {
  if (typeof season !== 'string' || !isLeagueSeason(season) || season >= currentLeagueSeason()) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid archive season' })
  }
  const directory = await clubSeasonDirectory(event, sources)
  const eligible = directory.filter(entry => entry.seasons.includes(season))
  if (!eligible.length) {
    throw createError({ statusCode: directory.some(entry => entry.partial) ? 503 : 404, statusMessage: 'Season unavailable' })
  }

  const responses = await Promise.allSettled(eligible.map(async ({ path, source }) => {
    const archived = await historicalLeagueSource(event, source, season)
    if (!archived || archived.season !== season || archived.teamName !== source.teamName) {
      return
    }
    const snapshot = await getCachedLeagueTeam(event, archived)
    if (snapshot.season === season && snapshot.team.name === source.teamName && snapshot.matches.length) {
      return { path, title: source.title, snapshot }
    }
  }))
  const teams = responses.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : [])
  if (!teams.length) {
    throw createError({ statusCode: 503, statusMessage: 'Archived schedule unavailable' })
  }
  const end = `${Number(season.slice(0, 4)) + 1}-06-30`
  const schedule = clubSchedule(teams, end, Date.now(), directory.length, season).weeks()
  return { ...schedule, incomplete: teams.length < eligible.length || directory.some(entry => entry.partial) }
}
