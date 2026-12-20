import type { RequestEvent } from 'nuxt/server'
import { createStorage, prefixStorage } from 'unstorage'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readSeasonAvailability, recordSeasonAvailability } from '../server/utils/league/seasonAvailability'

describe('verified league season availability', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps archive-only seasons out of the verified team list and separates adult from youth', async () => {
    const store = prefixStorage(createStorage(), 'cache')
    vi.stubGlobal('useStorage', () => store)
    const tasks: Promise<unknown>[] = []
    const event = { waitUntil: (promise: Promise<unknown>) => tasks.push(promise) } as unknown as RequestEvent
    recordSeasonAvailability(event, 'mannschaft-2', '2027/28', 'available')
    recordSeasonAvailability(event, 'mannschaft-jugend-2', '2026/27', 'unavailable')
    await Promise.all(tasks)
    expect(await readSeasonAvailability('mannschaft-2')).toEqual({ '2027/28': 'available' })
    expect(await readSeasonAvailability('mannschaft-jugend-2')).toEqual({ '2026/27': 'unavailable' })
    expect(await readSeasonAvailability('mannschaft-1')).toEqual({
      '2023/24': 'unavailable',
      '2024/25': 'available',
      '2025/26': 'available',
    })
  })

  it('lets a new result override earlier verification metadata', async () => {
    const store = createStorage()
    vi.stubGlobal('useStorage', () => store)
    const tasks: Promise<unknown>[] = []
    const event = { waitUntil: (promise: Promise<unknown>) => tasks.push(promise) } as unknown as RequestEvent
    recordSeasonAvailability(event, 'mannschaft-1', '2024/25', 'unavailable')
    await Promise.all(tasks)
    expect((await readSeasonAvailability('mannschaft-1'))['2024/25']).toBe('unavailable')
  })
})
