import sources from '#team-league-sources'
import { readLeaguePositions } from '../../utils/league/fetchNuLiga'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return readLeaguePositions(sources)
})
