import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { createError, defineHandler } from 'nuxt/server'
import { weeklyFixturesEnabled } from '#team-league-sources'
import { isClubTraining } from '../../shared/constants/homeCalendar'
import { fetchHomeCalendar } from '../utils/homeCalendar'

const interval = 15 * 60_000
let nextAttemptAt = 0
let lastResult: HomeCalendarPreview | undefined
let inFlight: Promise<HomeCalendarPreview> | undefined

export default defineHandler(async ({ req, res }) => {
  res.headers.set('Cache-Control', 'no-store')
  const fetchSite = req.headers.get('sec-fetch-site')
  if (req.headers.get('origin') !== new URL(req.url).origin
    || (fetchSite && fetchSite !== 'same-origin')) {
    throw createError({ status: 404 })
  }

  // Both representations join the same guarded feed request and cooldown.
  const summary = weeklyFixturesEnabled && new URL(req.url).searchParams.get('view') === 'training'
  function project(agenda: HomeCalendarPreview) {
    if (!summary) {
      return agenda
    }
    return {
      events: agenda.events.filter(isClubTraining).map(({ title, start, allDay }) => ({ title, start, allDay })),
      fetchedAt: agenda.fetchedAt,
    }
  }

  const now = Date.now()
  if (!inFlight && now < nextAttemptAt) {
    if (lastResult) {
      return project({ ...lastResult, source: 'memory' })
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
    if ('waitUntil' in req && typeof req.waitUntil === 'function') {
      req.waitUntil(inFlight.catch(() => {}))
    }
  }
  try {
    return project(await inFlight)
  }
  catch {
    throw createError({ status: 502, statusText: 'Calendar temporarily unavailable' })
  }
})
