import sources from '#team-league-sources'
import { listAvailableLeagueSeasons } from '../../utils/league/discoverSeasons'
import { readSeasonAvailability } from '../../utils/league/seasonAvailability'

export default defineEventHandler(async (event) => {
  const { team } = getQuery(event)
  const slug = typeof team === 'string' ? team : ''
  const path = `/mannschaften/${slug}`
  const source = Object.hasOwn(sources, path) ? sources[path] : undefined
  if (!source) {
    throw createError({ statusCode: 404, statusMessage: 'Team not found' })
  }
  const [verified, available] = await Promise.all([
    readSeasonAvailability(slug),
    listAvailableLeagueSeasons(event, source).catch((error: unknown) => {
      console.warn('[season catalogue]', error)
      return { seasons: [], partial: true }
    }),
  ])
  const confirmed = Object.keys(verified).filter(season => verified[season] === 'available')
  const seasons = [...new Set([...confirmed, ...available.seasons])].filter(season => verified[season] !== 'unavailable').sort().reverse()
  return { seasons, partial: available.partial }
})
