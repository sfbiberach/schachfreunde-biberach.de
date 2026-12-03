export interface ClubPulseTournament {
  title: string
  description?: string
  date: string
  dateEnd?: string
  path: string
}

type TournamentInput = Omit<ClubPulseTournament, 'date' | 'dateEnd'> & {
  date?: string | Date
  dateEnd?: string | Date
}

export function selectClubPulseTournament(tournaments: TournamentInput[], today: string | null): ClubPulseTournament | null {
  if (!today) {
    return null
  }

  return tournaments.flatMap(({ date, dateEnd, ...tournament }) => {
    if (typeof date !== 'string') {
      return []
    }
    const end = typeof dateEnd === 'string' ? dateEnd : undefined
    return (end || date) >= today ? [{ ...tournament, date, dateEnd: end }] : []
  }).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
}

export function getTournamentTiming(tournament: ClubPulseTournament, today: string) {
  if ((tournament.dateEnd || tournament.date) < today) {
    return
  }
  if (tournament.date < today) {
    return 'Läuft'
  }
  const time = (date: string) => Date.parse(`${date}T12:00:00Z`)
  const days = (time(tournament.date) - time(today)) / 86_400_000

  if (days === 0) {
    return 'Heute'
  }
  if (days === 1) {
    return 'Morgen'
  }
  return `In ${days} Tagen`
}
