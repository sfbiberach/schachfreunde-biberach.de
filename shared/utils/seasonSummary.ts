import type { LeagueSeasonSummary, LeagueTeamSnapshot } from '../types/league'
import { getMatchOutcome } from './matchOutcome'
import { reviewedScheduleTotal } from './reviewedSchedule'

// Use the selected season’s validated standings. Points are official totals,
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
  const end = `${Number(snapshot.season.slice(0, 4)) + 1}-07-01`
  const results = snapshot.matches.flatMap((game) => {
    if (game.status !== 'finished' || game.date < start || game.date >= end || game.date > today
      || /^spielfrei\b/iu.test(game.home.trim()) || /^spielfrei\b/iu.test(game.away.trim())
      || !Number.isFinite(Date.parse(game.date)) || new Date(game.date).toISOString().slice(0, 10) !== game.date) {
      return []
    }
    const outcome = getMatchOutcome(game, name)
    return outcome ? [{ game, outcome }] : []
  })

  // Only present a sequence when it accounts for every official game.
  if (results.length === played && new Set(results.map(({ game }) => game.id)).size === played) {
    // Sum the entire season before reducing the legacy form for older clients.
    // A ruling can override a board score. Never infer a record from points alone.
    const wins = results.filter(entry => entry.outcome === 'win').length
    const draws = results.filter(entry => entry.outcome === 'draw').length
    const pairings = new Set(results.map(({ game }) => JSON.stringify([game.date, game.time, game.home, game.away])))
    if (played > 0 && pairings.size === played && wins * 2 + draws === Number(summary.matchPoints.replace(',', '.'))) {
      summary.record = { wins, draws, losses: played - wins - draws }
    }
    summary.recent = results
      .sort(({ game: a }, { game: b }) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
      .slice(-5)
      .map(entry => entry.outcome)
  }
  // Sp can be more complete than a temporarily truncated portrait. Keep
  // the official count, but never invent the missing results or their order.
  const total = snapshot.completeSchedule ? snapshot.matches.length : reviewedScheduleTotal(snapshot)
  if (total && played <= total && results.length <= played
    && new Set(snapshot.matches.map(game => game.id)).size === snapshot.matches.length
    && snapshot.matches.every(game => game.status === 'finished' ? game.date <= today : game.date >= today && !game.result)
    && snapshot.matches.filter(game => game.status === 'finished').length === results.length
    && snapshot.matches.length - results.length <= total - played) {
    const points = Number(summary.matchPoints.replace(',', '.'))
    const known = results.reduce((sum, { outcome }) => sum + (outcome === 'win' ? 2 : outcome === 'draw' ? 1 : 0), 0)
    if (known <= points && points <= known + 2 * (played - results.length)) {
      summary.totalGames = total
    }
  }
  return summary
}
