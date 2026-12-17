import { createError, defineHandler } from 'nuxt/server'
import { weeklyFixturesEnabled } from '#team-league-sources'
import { isClubTraining } from '../../shared/constants/homeCalendar'
import { CalendarCooldown, createHomeCalendarCache } from '../utils/homeCalendarCache'

const readCalendar = createHomeCalendarCache()

export default defineHandler(async ({ req, res }) => {
  res.headers.set('Cache-Control', 'no-store')
  const fetchSite = req.headers.get('sec-fetch-site')
  if (req.headers.get('origin') !== new URL(req.url).origin
    || (fetchSite && fetchSite !== 'same-origin')) {
    throw createError({ status: 404 })
  }

  const query = new URL(req.url).searchParams
  const cache = useStorage('cache')
  try {
    const agenda = await readCalendar({
      read: key => cache.getItem(key),
      write: (key, value, ttl) => cache.setItem(key, value, { ttl }),
    }, (work) => {
      if ('waitUntil' in req && typeof req.waitUntil === 'function') {
        req.waitUntil(work)
      }
    }, query.get('recheck') === '1')
    if (weeklyFixturesEnabled && query.get('view') === 'training') {
      return {
        ...agenda,
        events: agenda.stale ? [] : agenda.events.filter(isClubTraining).map(({ title, start, allDay }) => ({ title, start, allDay })),
      }
    }
    return agenda
  }
  catch (error) {
    if (error instanceof CalendarCooldown) {
      res.headers.set('Retry-After', String(error.seconds))
      throw createError({ status: 429 })
    }
    throw createError({ status: 502, statusText: 'Calendar temporarily unavailable' })
  }
})
