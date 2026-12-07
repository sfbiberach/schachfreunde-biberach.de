import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { CALENDAR_PREVIEW_ORIGIN } from '../../shared/constants/homeCalendar'
import { fetchHomeCalendar } from '../utils/homeCalendar'

const interval = 15 * 60_000
let nextAttemptAt = 0
let lastResult: HomeCalendarPreview | undefined
let inFlight: Promise<HomeCalendarPreview> | undefined

export default defineEventHandler(async (event): Promise<HomeCalendarPreview> => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const fetchSite = getRequestHeader(event, 'sec-fetch-site')
  if (event.context.cloudflare?.url?.origin !== CALENDAR_PREVIEW_ORIGIN
    || getRequestHeader(event, 'origin') !== CALENDAR_PREVIEW_ORIGIN
    || (fetchSite && fetchSite !== 'same-origin')) {
    throw createError({ statusCode: 404 })
  }

  const now = Date.now()
  if (!inFlight && now < nextAttemptAt) {
    if (lastResult) {
      return { ...lastResult, source: 'memory' }
    }
    setResponseHeader(event, 'Retry-After', Math.ceil((nextAttemptAt - now) / 1000))
    throw createError({ statusCode: 429 })
  }

  // Keep the per-isolate cooldown and let simultaneous visits share the request.
  if (!inFlight) {
    nextAttemptAt = now + interval
    lastResult = undefined
    inFlight = fetchHomeCalendar()
      .then((events) => {
        lastResult = { events, fetchedAt: new Date().toISOString(), source: 'feed' }
        return lastResult
      })
      .finally(() => {
        inFlight = undefined
      })
    event.context.cloudflare.context.waitUntil(inFlight.catch(() => {}))
  }
  try {
    return await inFlight
  }
  catch {
    throw createError({ statusCode: 502, statusMessage: 'Calendar temporarily unavailable' })
  }
})
