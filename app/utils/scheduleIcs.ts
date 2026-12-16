import type { WeekFixture } from '~~/shared/types/clubPulse'
import { parseDateTime } from '@internationalized/date'

export function scheduleEvents(games: WeekFixture[], season: string) {
  return games.flatMap((game) => {
    if (!game.time || game.time === '00:00' || !/^\d{2}:\d{2}$/u.test(game.time)) {
      return []
    }
    let start: string
    try {
      // Never guess the UTC offset for a skipped or repeated local time.
      start = parseDateTime(`${game.date}T${game.time}`).toDate('Europe/Berlin', 'reject').toISOString()
    }
    catch {
      return []
    }

    // Identical for a derby in either team's view, independent of results.
    const youth = game.path.startsWith('/mannschaften/mannschaft-jugend-')
    const uidKey = JSON.stringify(['nuLiga', season, youth, game.home, game.away, game.round || start])
    const title = `${youth ? 'Jugend: ' : ''}${game.home} – ${game.away}`
    // With identical start and end the existing serializer omits DTEND.
    return [{ title, start, end: start, allDay: false, uidKey }]
  })
}
