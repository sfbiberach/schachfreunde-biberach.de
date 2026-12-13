import type { ClubPulseResponse, ClubPulseResultWindow, ClubPulseTeamMatch, ClubPulseWeek } from '~~/shared/types/clubPulse'
import type { LeagueMatch, LeagueTeamSnapshot } from '~~/shared/types/league'
import { currentLeagueSeason, isLeagueSnapshotStale } from '../../shared/constants/league'

export interface ClubPulseTeamInput {
  path: string
  title: string
  snapshot: LeagueTeamSnapshot
}

interface BuildClubPulseOptions {
  teams: ClubPulseTeamInput[]
  today: string
  generatedAt: string
  configuredTeams?: number
  limit?: number
}

function latestResultWindow(matches: ClubPulseTeamMatch[]): ClubPulseResultWindow | undefined {
  const latest = matches.find(({ match }) => match.result)
  if (!latest) {
    return
  }

  const date = latest.match.date
  const day = new Date(`${date}T12:00:00Z`)
  const start = new Date(day)
  const end = new Date(day)
  if (day.getUTCDay() === 0) {
    start.setUTCDate(day.getUTCDate() - 1)
  }
  else if (day.getUTCDay() === 6) {
    end.setUTCDate(day.getUTCDate() + 1)
  }
  const from = start.toISOString().slice(0, 10)
  const to = end.toISOString().slice(0, 10)

  const byMeeting = new Map<string, ClubPulseTeamMatch>()
  for (const entry of matches) {
    if (entry.match.result && entry.match.date >= from && entry.match.date <= to) {
      const key = `${entry.team.season}/${entry.match.id}`
      if (!byMeeting.has(key)) {
        byMeeting.set(key, entry)
      }
    }
  }

  return { from, to, matches: [...byMeeting.values()] }
}

// The incoming date is a Berlin calendar label. Shift calendar days in UTC
// so weeks starting or ending at a daylight-saving change stay seven days long.
function weekBounds(date: string) {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  const from = day.toISOString().slice(0, 10)
  day.setUTCDate(day.getUTCDate() + 6)
  return { from, to: day.toISOString().slice(0, 10) }
}

function matchWeek(teams: ClubPulseTeamInput[], total: number, today: string, now: number): ClubPulseWeek {
  const season = currentLeagueSeason(now)
  const start = `${season.slice(0, 4)}-07-01`
  const end = `${Number(season.slice(0, 4)) + 1}-07-01`
  const plans = new Map<string, { name: string, matches: LeagueMatch[] }>()
  for (const { path, snapshot } of teams) {
    if (snapshot.season !== season || isLeagueSnapshotStale(snapshot, now)) {
      continue
    }
    const name = snapshot.team.name
    const matches = snapshot.matches.filter(match => match.date >= start && match.date < end
      && (match.home === name || match.away === name))
    if (matches.length) {
      plans.set(path, { name, matches: [...new Map(matches.map(match => [match.id, match])).values()] })
    }
  }

  function collect(date: string, previous: boolean): ClubPulseWeek {
    const { from, to } = weekBounds(date)
    const entries: ClubPulseWeek['teams'] = {}
    for (const [path, { name, matches }] of plans) {
      const games = matches.filter(match => match.date >= from && match.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
      // A gap is only evidence of a bye if this season's plan spans it.
      if (!games.length && !(matches.some(m => m.date < from) && matches.some(m => m.date > to))) {
        continue
      }
      const game = games.findLast(confirmed) ?? games[0]
      entries[path] = game
        ? {
            name,
            count: games.length,
            match: {
              date: game.date,
              time: game.time,
              home: game.home,
              away: game.away,
              result: confirmed(game) ? game.result : undefined,
            },
          }
        : null
    }
    return { from, to, previous, teams: entries }
  }

  function confirmed(match: LeagueMatch) {
    return match.status === 'finished' && !!match.result?.trim() && match.date <= today
  }

  const current = collect(today, false)
  const entries = Object.values(current.teams)
  if (entries.length === total && entries.every(entry => entry === null)) {
    const earlier = [...plans.values()].flatMap(plan => plan.matches).filter(match => match.date < current.from && confirmed(match)).map(match => match.date).sort().at(-1)
    if (earlier) {
      return collect(earlier, true)
    }
  }
  return current
}

export function buildClubPulseResponse({
  teams,
  today,
  generatedAt,
  configuredTeams = teams.length,
  limit = 3,
}: BuildClubPulseOptions): ClubPulseResponse {
  const matches = teams.flatMap(({ path, title, snapshot }) => {
    const team = {
      path,
      title,
      name: snapshot.team.name,
      competition: snapshot.team.competition,
      season: snapshot.season,
    }

    return snapshot.matches.map(match => ({ team, match }))
  })

  const upcomingMatches = matches
    .filter(({ match }) => match.status === 'scheduled' && match.date >= today)
    .sort((a, b) => a.match.date.localeCompare(b.match.date) || a.team.title.localeCompare(b.team.title, 'de'))
    .slice(0, limit)

  const finishedMatches = matches
    .filter(({ match }) => match.status === 'finished' && match.date <= today)
    .sort((a, b) => b.match.date.localeCompare(a.match.date) || a.team.title.localeCompare(b.team.title, 'de'))

  return {
    week: matchWeek(teams, configuredTeams, today, Date.parse(generatedAt)),
    generatedAt,
    configuredTeams,
    availableTeams: teams.length,
    upcomingMatches,
    recentMatches: finishedMatches.slice(0, limit),
    resultWindow: latestResultWindow(finishedMatches),
  }
}
