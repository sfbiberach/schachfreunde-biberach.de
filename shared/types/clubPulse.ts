import type { LeagueMatch } from './league'

export interface ClubPulseTeam {
  title: string
  name: string
  path: string
  competition?: string
  season: string
}

export interface ClubPulseTeamMatch {
  team: ClubPulseTeam
  match: LeagueMatch
}

export interface ClubPulseResultWindow {
  from: string
  to: string
  matches: ClubPulseTeamMatch[]
}

export interface ClubPulseWeek {
  from: string
  to: string
  previous: boolean
  preview?: boolean
  // Missing path means unavailable, null means a confirmed bye.
  teams: Record<string, {
    name: string
    count: number
    match: Pick<LeagueMatch, 'date' | 'time' | 'home' | 'away' | 'result'>
  } | null>
}

export interface ClubPulseResponse {
  week: ClubPulseWeek
  generatedAt: string
  configuredTeams: number
  availableTeams: number
  upcomingMatches: ClubPulseTeamMatch[]
  recentMatches: ClubPulseTeamMatch[]
  resultWindow?: ClubPulseResultWindow
}
