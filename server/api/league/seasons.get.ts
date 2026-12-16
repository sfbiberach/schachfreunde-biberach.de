import sources, { weeklyFixturesEnabled } from '#team-league-sources'
import { clubSeasonDirectory, teamSeasonDirectory } from '../../utils/league/scheduleSeasons'

export default defineEventHandler(async (event) => {
  const { team } = getQuery(event)
  if (weeklyFixturesEnabled && team === 'all') {
    const directory = await clubSeasonDirectory(event, sources)
    return {
      seasons: [...new Set(directory.flatMap(entry => entry.seasons))].sort().reverse(),
      partial: directory.some(entry => entry.partial),
    }
  }
  const slug = typeof team === 'string' ? team : ''
  const path = `/mannschaften/${slug}`
  const source = Object.hasOwn(sources, path) ? sources[path] : undefined
  if (!source) {
    throw createError({ statusCode: 404, statusMessage: 'Team not found' })
  }
  return teamSeasonDirectory(event, slug, source)
})
