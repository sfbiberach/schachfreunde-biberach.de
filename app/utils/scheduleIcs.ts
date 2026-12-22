import type { WeekFixture } from '~~/shared/types/clubPulse'
import { parseDate, parseDateTime } from '@internationalized/date'

export function scheduleEvents(games: WeekFixture[], season: string) {
  return games.flatMap((game) => {
    const { time } = game
    const allDay = !time || time === '00:00'
    let start: string
    let end: string
    try {
      if (allDay) {
        // A date-only entry records the fixture without blocking the whole day.
        start = game.date
        end = parseDate(start).add({ days: 1 }).toString()
      }
      else {
        if (!/^\d{2}:\d{2}$/u.test(time)) {
          return []
        }
        // Never guess the UTC offset for a skipped or repeated local time.
        start = parseDateTime(`${game.date}T${time}`).toDate('Europe/Berlin', 'reject').toISOString()
        end = start
      }
    }
    catch {
      return []
    }

    // Identical for a derby in either team's view, independent of results.
    const youth = game.path.startsWith('/mannschaften/mannschaft-jugend-')
    const uidKey = JSON.stringify(['nuLiga', season, youth, game.home, game.away, game.round || start])
    const title = `${youth ? 'Jugend: ' : ''}${game.home} – ${game.away}`
    return [{ title: allDay ? `${title} (ohne Uhrzeit)` : title, start, end, allDay, transparent: allDay, uidKey }]
  })
}
