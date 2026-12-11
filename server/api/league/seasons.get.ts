import sources from '#team-league-sources'
import { listArchivedLeagueSeasons } from '../../utils/league/discoverSeasons'

export default defineEventHandler(async (event) => {
  const slug = getQuery(event).team
  const path = `/mannschaften/${typeof slug === 'string' ? slug : ''}`
  const source = Object.hasOwn(sources, path) ? sources[path] : undefined
  if (!source) {
    throw createError({ statusCode: 404, statusMessage: 'Team not found' })
  }
  return { seasons: await listArchivedLeagueSeasons(event, source) }
})
