export interface LeagueSource {
  provider: 'nuliga'
  season: string
  groupUrl: string
  teamName: string
}

export interface LeaguePlayer {
  board: string
  name: string
  rating?: number
  role: 'starter' | 'reserve'
  appearances?: number
  boardPoints?: string
}

export interface LeagueMatch {
  id: string
  date: string
  time?: string
  round?: string
  home: string
  away: string
  status: 'scheduled' | 'finished'
  result?: string
  reportUrl?: string
}

export interface LeagueStanding {
  rank: string
  teamName: string
  played: string
  matchPoints: string
  boardPoints: string
}

export type LeagueOutcome = 'win' | 'draw' | 'loss'

export interface LeagueSeasonSummary {
  played: number
  totalGames?: number
  matchPoints: string
  recent: LeagueOutcome[]
  record?: { wins: number, draws: number, losses: number }
}

export interface LeaguePosition {
  season: string
  fetchedAt: string
  rank: number
  total: number
}

export interface LeagueDirectoryEntry extends LeaguePosition {
  summary?: LeagueSeasonSummary
}

export interface LeagueTeamSnapshot {
  schemaVersion: 1
  sourceUrl: string
  fetchedAt: string
  season: string
  team: {
    name: string
    competition?: string
  }
  lineupRestricted?: boolean
  // False means an explicit conflict. Missing means unverified or a legacy snapshot.
  completeSchedule?: boolean
  players: LeaguePlayer[]
  matches: LeagueMatch[]
  standings?: LeagueStanding[] | null
}
