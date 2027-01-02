import type { HomeCalendarEvent, HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { z } from 'zod'
import { CALENDAR_MAX_AGE, calendarAge } from '../../shared/constants/homeCalendar'
import { fetchHomeCalendar, googleEventUrl } from './homeCalendar'

export const calendarKey = 'home-calendar:v1'
const retryKey = `${calendarKey}:retry`
const backoff = 5 * 60_000
const date = z.union([z.iso.datetime(), z.iso.date()])
const snapshotSchema = z.object({
  fetchedAt: z.iso.datetime(),
  events: z.array(z.object({
    occurrenceId: z.string(),
    title: z.string().min(1),
    start: date,
    end: date,
    allDay: z.boolean(),
    description: z.string().optional(),
    location: z.string().optional(),
    eventUrl: z.string().refine(value => !!googleEventUrl(value)).optional(),
  })).max(200),
})

interface CalendarStorage {
  read: (key: string) => Promise<unknown>
  write: (key: string, data: number | Snapshot, ttl: number) => Promise<void>
}

type Snapshot = Pick<HomeCalendarPreview, 'events' | 'fetchedAt'>

export class CalendarCooldown extends Error {
  constructor(readonly seconds: number) {
    super('Calendar refresh on cooldown')
  }
}

// One instance per isolate. KV shares successful snapshots and a short failure
// cooldown across restarts, but is eventually consistent, not a distributed lock.
export function createHomeCalendarCache(load: () => Promise<HomeCalendarEvent[]> = fetchHomeCalendar) {
  let saved: Snapshot | undefined
  let reading: Promise<void> | undefined
  let refreshing: Promise<Snapshot> | undefined
  let retryAt = 0

  async function restore(store: CalendarStorage) {
    const parsed = snapshotSchema.safeParse(await store.read(calendarKey).catch(() => null))
    if (parsed.success && calendarAge(parsed.data.fetchedAt, Date.now()) !== 'expired'
      && (!saved || Date.parse(parsed.data.fetchedAt) > Date.parse(saved.fetchedAt))) {
      saved = parsed.data
    }
  }

  async function refresh(store: CalendarStorage, checkStorage: boolean) {
    // Another isolate might already have updated KV. A stale memory hit
    // returns immediately while this check runs in the background.
    if (checkStorage) {
      await restore(store)
      if (saved && calendarAge(saved.fetchedAt, Date.now()) === 'fresh') {
        return saved
      }
    }
    const retry = await store.read(retryKey).catch(() => null)
    const now = Date.now()
    if (typeof retry === 'number' && retry > now && retry <= now + backoff) {
      retryAt = retry
      throw new CalendarCooldown(Math.ceil((retry - now) / 1000))
    }
    let events: HomeCalendarEvent[]
    try {
      events = await load()
    }
    catch (error) {
      retryAt = Date.now() + backoff
      await store.write(retryKey, retryAt, backoff / 1000).catch(() => {})
      throw error
    }
    const snapshot = { events, fetchedAt: new Date().toISOString() }
    saved = snapshot
    await store.write(calendarKey, snapshot, CALENDAR_MAX_AGE / 1000)
      .catch(() => console.warn('[calendar] Could not persist snapshot'))
    return snapshot
  }

  return async (store: CalendarStorage, waitUntil: (work: Promise<void>) => void, recheck = false): Promise<HomeCalendarPreview> => {
    // A follow-up can join the original refresh or read its result from KV.
    // It must never start another Google request, even on a different Worker.
    if (recheck) {
      if (refreshing) {
        await refreshing.catch(() => {})
      }
      else if (!saved || calendarAge(saved.fetchedAt, Date.now()) !== 'fresh') {
        await restore(store)
      }
      const age = saved && calendarAge(saved.fetchedAt, Date.now())
      if (!saved || age === 'expired') {
        throw new Error('No calendar snapshot available')
      }
      return { ...saved, source: 'cache', stale: age === 'stale' }
    }

    const hasMemory = saved && calendarAge(saved.fetchedAt, Date.now()) !== 'expired'
    if (!refreshing && Date.now() >= retryAt && !hasMemory) {
      reading ??= restore(store).finally(() => {
        reading = undefined
      })
      await reading
    }
    const now = Date.now()
    const age = saved && calendarAge(saved.fetchedAt, now)
    if (saved && age === 'fresh') {
      return { ...saved, source: 'cache', stale: false }
    }
    if (!refreshing && now >= retryAt) {
      refreshing = refresh(store, !!hasMemory).finally(() => {
        refreshing = undefined
      })
      // Only the initiating request owns the Worker I/O context.
      waitUntil(refreshing.then(() => {}, () => {}))
    }
    if (saved && age === 'stale') {
      return { ...saved, source: 'cache', stale: true }
    }
    if (!refreshing) {
      throw new CalendarCooldown(Math.ceil((retryAt - now) / 1000))
    }
    return { ...await refreshing, source: 'feed', stale: false }
  }
}
