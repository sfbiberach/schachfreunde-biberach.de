export function findNextTournament<T extends { path: string, date?: string }>(tournaments: T[], today: string) {
  return tournaments
    .filter(tournament => tournament.date && /^\d{4}-\d{2}-\d{2}$/.test(tournament.date) && tournament.date >= today)
    .sort((a, b) => a.date!.localeCompare(b.date!) || a.path.localeCompare(b.path))[0]
}
