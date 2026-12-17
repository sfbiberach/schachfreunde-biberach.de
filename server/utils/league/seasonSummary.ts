import type { LeagueSeasonSummary, LeagueTeamSnapshot } from '../../../shared/types/league'
import { getMatchOutcome } from '../../../shared/utils/matchOutcome'

// Called only for a current, validated standings row. Points are official totals,
// not a calculation from board scores (which may omit administrative decisions).
export function seasonSummary(snapshot: LeagueTeamSnapshot, today: string): LeagueSeasonSummary | undefined {
  const name = snapshot.team.name
  const row = snapshot.standings?.find(entry => entry.teamName === name)
  if (!row) {
    return
  }
  const played = Number(row.played)
  const summary: LeagueSeasonSummary = { played, matchPoints: row.matchPoints.replace('.', ','), recent: [] }
  const start = `${snapshot.season.slice(0, 4)}-07-01`
  const results = snapshot.matches.flatMap((game) => {
    if (game.status !== 'finished' || game.date < start || game.date > today
      || !Number.isFinite(Date.parse(game.date)) || new Date(game.date).toISOString().slice(0, 10) !== game.date) {
      return []
    }
    const outcome = getMatchOutcome(game, name)
    return outcome ? [{ game, outcome }] : []
  })

  // Only present a sequence when it accounts for every official game.
  if (results.length === played && new Set(results.map(({ game }) => game.id)).size === played) {
    summary.recent = results
      .sort(({ game: a }, { game: b }) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
      .slice(-5)
      .map(entry => entry.outcome)
  }
  return summary
}
