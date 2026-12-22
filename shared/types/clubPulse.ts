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

export interface WeekFixture {
  path: string
  otherPath?: string
  own: string
  home: string
  away: string
  date: string
  time?: string
  round?: string
  result?: string
}

export interface ClubPulseWeek {
  fixtures?: WeekFixture[]
  partial?: boolean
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

export interface LeagueSchedule {
  incomplete?: boolean
  unavailableTeams?: string[]
  staleTeams?: string[]
  start: string
  current: string
  weeks: ScheduleWeek[]
}

export interface ScheduleWeek extends Pick<ClubPulseWeek, 'from' | 'to' | 'fixtures' | 'partial'> {
  // On a partial week, only these teams are known to have a bye.
  idle?: string[]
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

export type LandingPulse = Pick<ClubPulseResponse, 'week' | 'generatedAt' | 'availableTeams' | 'upcomingMatches'>
