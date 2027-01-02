import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchHomeCalendar } from '../server/utils/homeCalendar'
import { CalendarCooldown, calendarKey, createHomeCalendarCache } from '../server/utils/homeCalendarCache'
import { CALENDAR_MAX_AGE, displayedCalendarAge } from '../shared/constants/homeCalendar'

const start = Date.parse('2026-12-15T10:00:00Z')
const minute = 60_000
const empty = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//DE\r\nEND:VCALENDAR'
const valid = empty.replace('END:VCALENDAR', [
  'BEGIN:VEVENT',
  'UID:training',
  'DTSTART:20261218T170000Z',
  'SUMMARY:Jugendtraining',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n'))

function fixture() {
  const kv = new Map<string, unknown>()
  const store = {
    read: async (key: string) => kv.get(key),
    write: async (key: string, value: unknown) => {
      kv.set(key, structuredClone(value))
    },
  }
  const pending: Promise<void>[] = []
  const fetcher = vi.fn(async () => valid)
  const load = () => fetchHomeCalendar(async () => new Response(await fetcher(), { headers: { 'content-type': 'text/calendar' } }))
  function worker() {
    const read = createHomeCalendarCache(load)
    return (recheck = false) => read(store, work => pending.push(work), recheck)
  }
  return { worker, read: worker(), kv, fetcher, store, drain: () => Promise.all(pending) }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(start)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('calendar snapshot', () => {
  it('shares cold reads and reuses a fresh KV snapshot in a new isolate', async () => {
    const { read, worker, fetcher, kv } = fixture()
    const [one, two] = await Promise.all([read(), read()])
    expect(one).toEqual(two)
    expect(one.events[0]?.title).toBe('Jugendtraining')
    expect(one.fetchedAt).toBe(new Date(start).toISOString())
    expect(kv.has(calendarKey)).toBe(true)
    vi.setSystemTime(start + 15 * minute - 1)
    expect((await worker()()).stale).toBe(false)
    expect((await read()).stale).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('returns stale at 15 minutes before a shared refresh finishes, then accepts a valid empty feed', async () => {
    const { read, worker, fetcher, drain } = fixture()
    const original = await read()
    vi.setSystemTime(start + 15 * minute)
    const feed = Promise.withResolvers<string>()
    fetcher.mockReturnValueOnce(feed.promise)
    const [one, two] = await Promise.all([read(), read()])
    expect(one).toMatchObject({ stale: true, fetchedAt: original.fetchedAt, events: original.events })
    expect(two).toEqual(one)
    expect(displayedCalendarAge(original, Date.now())).toBe('stale')
    feed.resolve(empty)
    await drain()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(await worker()()).toMatchObject({ stale: false, events: [], fetchedAt: new Date().toISOString() })
  })

  it('lets an open page pick up the replacement without starting another feed read', async () => {
    const { read, worker, fetcher } = fixture()
    const old = await read()
    vi.setSystemTime(start + 17 * minute)
    const feed = Promise.withResolvers<string>()
    fetcher.mockReturnValueOnce(feed.promise)
    expect(await read()).toMatchObject({ stale: true, fetchedAt: old.fetchedAt })
    const update = read(true)
    const other = worker()
    expect(await other(true)).toMatchObject({ stale: true, fetchedAt: old.fetchedAt })
    feed.resolve(valid.replace('170000Z', '180000Z'))
    const updated = await update
    expect(updated.stale).toBe(false)
    expect(updated.events[0]?.start).toBe('2026-12-18T18:00:00.000Z')
    expect(await other(true)).toEqual(updated)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('never triggers a feed on a cache-only miss, failed refresh or expired fallback', async () => {
    const { read, fetcher } = fixture()
    await expect(read(true)).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
    const old = await read()
    vi.setSystemTime(start + 17 * minute)
    fetcher.mockRejectedValueOnce(new Error('offline'))
    await read()
    expect(await read(true)).toMatchObject({ stale: true, events: old.events, fetchedAt: old.fetchedAt })
    vi.setSystemTime(start + CALENDAR_MAX_AGE)
    await expect(read(true)).rejects.toThrow()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it.each(['timeout', 'invalid', 'incomplete', 'missing start'])('preserves success on %s and backs off across restarts', async (reason) => {
    const { read, worker, fetcher, drain, kv } = fixture()
    const original = await read()
    const cached = kv.get(calendarKey)
    vi.setSystemTime(start + 15 * minute)
    if (reason === 'timeout') {
      fetcher.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'))
    }
    else {
      fetcher.mockResolvedValueOnce(reason === 'invalid'
        ? '<html></html>'
        : reason === 'incomplete'
          ? valid.replace('END:VCALENDAR', '')
          : valid.replace('DTSTART:20261218T170000Z', ''))
    }
    expect((await worker()()).stale).toBe(true)
    await drain()
    expect(kv.get(calendarKey)).toEqual(cached)
    expect(await worker()()).toMatchObject({ stale: true, events: original.events, fetchedAt: original.fetchedAt })
    await drain()
    expect(fetcher).toHaveBeenCalledTimes(2)
    vi.setSystemTime(start + 20 * minute)
    fetcher.mockResolvedValueOnce(valid.replace('170000Z', '180000Z'))
    await read()
    await drain()
    expect((await read()).events[0]?.start).toBe('2026-12-18T18:00:00.000Z')
  })

  it('refuses expired or corrupted data and never invents empty success on cold failure', async () => {
    const { read, worker, fetcher, kv } = fixture()
    const original = await read()
    vi.setSystemTime(start + CALENDAR_MAX_AGE)
    expect(displayedCalendarAge(original, Date.now())).toBe('expired')
    fetcher.mockRejectedValueOnce(new Error('offline'))
    await expect(read()).rejects.toThrow('offline')
    kv.set(calendarKey, { fetchedAt: new Date().toISOString(), events: [{}] })
    await expect(worker()()).rejects.toBeInstanceOf(CalendarCooldown)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('checks a newer KV copy before repeating another Worker refresh', async () => {
    const { read, worker, fetcher, drain } = fixture()
    await read()
    vi.setSystemTime(start + 15 * minute)
    const other = worker()
    fetcher.mockResolvedValueOnce(empty)
    await other()
    await drain()
    expect((await read()).stale).toBe(true)
    await drain()
    expect(await read()).toMatchObject({ stale: false, events: [] })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('keeps a cold upstream failure distinct from an empty calendar', async () => {
    const { read, worker, fetcher, kv } = fixture()
    fetcher.mockResolvedValueOnce('not a calendar')
    await expect(read()).rejects.toThrow()
    expect(kv.has(calendarKey)).toBe(false)
    await expect(worker()()).rejects.toBeInstanceOf(CalendarCooldown)
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('serves the shared memory copy if storage fails', async () => {
    const { read, store, fetcher } = fixture()
    vi.spyOn(store, 'read').mockRejectedValue(new Error('KV read'))
    vi.spyOn(store, 'write').mockRejectedValue(new Error('KV write'))
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await read()
      expect((await read()).events[0]?.title).toBe('Jugendtraining')
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(warning).toHaveBeenCalledOnce()
    }
    finally {
      warning.mockRestore()
    }
  })
})
