import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { CALENDAR_PREVIEW_ORIGIN } from '../../shared/constants/homeCalendar'
import { fetchHomeCalendar } from '../utils/homeCalendar'

const interval = 15 * 60_000
let nextAttemptAt = 0
let lastResult: HomeCalendarPreview | undefined

export default defineEventHandler(async (event): Promise<HomeCalendarPreview> => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const fetchSite = getRequestHeader(event, 'sec-fetch-site')
  if (event.context.cloudflare?.url?.origin !== CALENDAR_PREVIEW_ORIGIN
    || getRequestHeader(event, 'origin') !== CALENDAR_PREVIEW_ORIGIN
    || (fetchSite && fetchSite !== 'same-origin')) {
    throw createError({ statusCode: 404 })
  }

  const now = Date.now()
  if (now < nextAttemptAt) {
    if (lastResult) {
      return { ...lastResult, source: 'memory' }
    }
    setResponseHeader(event, 'Retry-After', Math.ceil((nextAttemptAt - now) / 1000))
    throw createError({ statusCode: 429 })
  }

  // Claim the interval before awaiting so parallel visits never fan out within
  // an isolate. Only parsed results live in memory, with no storage bindings.
  nextAttemptAt = now + interval
  lastResult = undefined
  try {
    const events = await fetchHomeCalendar()
    lastResult = { events, fetchedAt: new Date().toISOString(), source: 'feed' }
    return lastResult
  }
  catch {
    throw createError({ statusCode: 502, statusMessage: 'Calendar temporarily unavailable' })
  }
})
