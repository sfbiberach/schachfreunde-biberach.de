import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useLeagueSeasons } from '../app/composables/useLeagueSeasons'

describe('season menu directory', () => {
  const fetch = vi.fn()

  beforeEach(() => {
    const state = new Map()
    vi.stubGlobal('useState', (key: string, init: () => unknown) => {
      if (!state.has(key)) {
        state.set(key, ref(init()))
      }
      return state.get(key)
    })
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('$fetch', fetch.mockReset())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('coalesces pointer, focus and opening and reuses the result on return', async () => {
    fetch.mockResolvedValue({ seasons: ['2025/26'], partial: false })
    const directory = useLeagueSeasons('all')
    const request = directory.load()
    expect(directory.loading.value).toBe(true)
    await Promise.all([request, directory.load(), directory.load()])
    expect(directory.loading.value).toBe(false)
    const revisit = useLeagueSeasons('all')
    await revisit.load()
    expect(revisit.seasons.value).toEqual(['2025/26'])
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('/api/league/seasons', { query: { team: 'all' }, retry: 0, timeout: 12_000 })
    expect(useLeagueSeasons('mannschaft-1').seasons.value).toEqual([])
  })

  it('refreshes partial indexes sooner and keeps known seasons through failure', async () => {
    fetch.mockResolvedValueOnce({ seasons: ['2024/25'], partial: true })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ seasons: ['2025/26', '2024/25'], partial: false })
    const directory = useLeagueSeasons('mannschaft-1')
    await directory.load()
    expect(directory.partial.value).toBe(true)
    vi.advanceTimersByTime(5 * 60_000)
    await directory.load()
    expect(directory.error.value).toBe(true)
    expect(directory.seasons.value).toEqual(['2024/25'])
    await directory.load()
    expect(directory.error.value).toBe(false)
    expect(directory.partial.value).toBe(false)
    vi.advanceTimersByTime(29 * 60_000)
    await directory.load()
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})
