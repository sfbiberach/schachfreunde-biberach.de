import type { LeagueMatch, LeagueOutcome } from '../types/league'

export function getMatchOutcome(match: Pick<LeagueMatch, 'home' | 'away' | 'result'>, teamName: string): LeagueOutcome | null {
  const score = match.result?.match(/^\s*(\d+(?:[,.]\d+)?)\s*:\s*(\d+(?:[,.]\d+)?)\s*$/u)
  const home = match.home === teamName
  if (!score?.[1] || !score[2] || !teamName || home === (match.away === teamName)) {
    return null
  }
  const left = Number(score[1].replace(',', '.'))
  const right = Number(score[2].replace(',', '.'))
  if (left === right) {
    return 'draw'
  }
  return (home ? left > right : right > left) ? 'win' : 'loss'
}
