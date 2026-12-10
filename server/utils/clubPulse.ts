import type { ClubPulseResponse, ClubPulseResultWindow, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'
import type { LeagueTeamSnapshot } from '~~/shared/types/league'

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
    generatedAt,
    configuredTeams,
    availableTeams: teams.length,
    upcomingMatches,
    recentMatches: finishedMatches.slice(0, limit),
    resultWindow: latestResultWindow(finishedMatches),
  }
}
