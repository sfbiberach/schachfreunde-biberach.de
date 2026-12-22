import type { LeagueSchedule } from '~~/shared/types/clubPulse'

// A partial week alone does not mean a team source failed (e.g. a bye).
export function scheduleAvailability(
  schedule: Pick<LeagueSchedule, 'incomplete' | 'unavailableTeams' | 'staleTeams'> | undefined,
  teams: { path: string, title: string }[],
  selected = '',
) {
  if (!schedule?.incomplete) {
    return
  }
  const missing = schedule.unavailableTeams ?? []
  if (selected && missing.length && !missing.includes(selected)) {
    return
  }
  const affected = selected
    ? [selected]
    : missing
  const title = affected.length === 1 && teams.find(team => team.path === affected[0])?.title
  const all = selected
    ? missing.includes(selected)
    : teams.length > 0 && teams.every(team => missing.includes(team.path))
  const stale = affected.some(path => schedule.staleTeams?.includes(path))
  if (stale) {
    return all
      ? 'Der aktuelle Spielplan ist bei nuLiga nicht verfügbar. Gespeicherte Ergebnisse können veraltet sein.'
      : 'Der Spielplan ist unvollständig. Einzelne Ergebnisse können veraltet sein.'
  }
  if (title) {
    return `Für die ${title} fehlen derzeit Daten von nuLiga.`
  }
  return all ? 'Der Spielplan ist bei nuLiga gerade nicht verfügbar.' : 'Für einzelne Mannschaften fehlen derzeit Daten von nuLiga.'
}
