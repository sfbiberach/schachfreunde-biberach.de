declare module '#team-league-sources' {
  export const weeklyFixturesEnabled: boolean
  export const useBuildTeamRoster: boolean
  const sources: Record<string, import('./league').LeagueSource & { title: string }>
  export default sources
}
