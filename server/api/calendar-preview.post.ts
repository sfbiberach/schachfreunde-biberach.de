import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { createError, defineHandler } from 'nuxt/server'
import { CALENDAR_PREVIEW_ORIGIN } from '../../shared/constants/homeCalendar'
import { fetchHomeCalendar } from '../utils/homeCalendar'

const interval = 15 * 60_000
let nextAttemptAt = 0
let lastResult: HomeCalendarPreview | undefined
let inFlight: Promise<HomeCalendarPreview> | undefined

export default defineHandler(async ({ req, res }): Promise<HomeCalendarPreview> => {
  res.headers.set('Cache-Control', 'no-store')
  const fetchSite = req.headers.get('sec-fetch-site')
  if (!('waitUntil' in req) || typeof req.waitUntil !== 'function'
    || new URL(req.url).origin !== CALENDAR_PREVIEW_ORIGIN
    || req.headers.get('origin') !== CALENDAR_PREVIEW_ORIGIN
    || (fetchSite && fetchSite !== 'same-origin')) {
    throw createError({ status: 404 })
  }

  const now = Date.now()
  if (!inFlight && now < nextAttemptAt) {
    if (lastResult) {
      return { ...lastResult, source: 'memory' }
    }
    res.headers.set('Retry-After', String(Math.ceil((nextAttemptAt - now) / 1000)))
    throw createError({ status: 429 })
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
    req.waitUntil(inFlight.catch(() => {}))
  }
  try {
    return await inFlight
  }
  catch {
    throw createError({ status: 502, statusText: 'Calendar temporarily unavailable' })
  }
})
