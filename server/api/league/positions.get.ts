import sources from '#team-league-sources'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'
import { archivedSchedule, currentSchedule, directoryPreview } from '../../utils/league/scheduleSeasons'

// One public overview per Worker isolate, with the same strict freshness window
// as the current-season API. Never cache partial results or historical queries.
type Preview = ReturnType<typeof rememberPreview>
let cached: { preview: Preview, expires: number } | undefined

function rememberPreview({ positions, games, season, schedule, cacheSeconds }: Awaited<ReturnType<typeof currentSchedule>>, started: number) {
  const { incomplete, unavailableTeams, staleTeams } = schedule
  const preview = { positions, games, season, complete: cacheSeconds > 0, schedule: { incomplete, unavailableTeams, staleTeams } }
  if (cacheSeconds) {
    cached = { preview, expires: started + cacheSeconds * 1000 }
  }
  return preview
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { fixtures, season } = getQuery(event)
  const started = Date.now()
  // Rendering the overview must never start a provider request.
  if (fixtures === 'cached') {
    if (cached && cached.expires > started) {
      return cached.preview
    }
    return rememberPreview(await currentSchedule(undefined, sources), started)
  }
  if (fixtures === 'preview') {
    return directoryPreview(sources, event)
  }
  if (fixtures !== '1') {
    return readLeaguePositions(sources)
  }
  if (season !== undefined) {
    return { schedule: await archivedSchedule(event, sources, season) }
  }
  const current = await currentSchedule(event, sources)
  rememberPreview(current, started)
  const { cacheSeconds, ...result } = current
  if (cacheSeconds) {
    setResponseHeader(event, 'Cache-Control', `private, max-age=${cacheSeconds}, must-revalidate`)
  }
  return result
})
