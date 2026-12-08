import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { useDelayedPending } from './useDelayedPending'

describe('useDelayedPending', () => {
  let scope: ReturnType<typeof effectScope>

  beforeEach(() => {
    vi.useFakeTimers()
    scope = effectScope()
  })
  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('does not expose a skeleton for a fast result or error', () => {
    const pending = ref(true)
    const visible = scope.run(() => useDelayedPending(pending))!

    vi.advanceTimersByTime(90)
    pending.value = false
    vi.advanceTimersByTime(175)
    expect(visible.value).toBe(false)
  })

  it('waits 175 ms for a cold result and clears immediately on settlement', () => {
    const pending = ref(true)
    const visible = scope.run(() => useDelayedPending(pending))!

    vi.advanceTimersByTime(174)
    expect(visible.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(visible.value).toBe(true)
    pending.value = false
    expect(visible.value).toBe(false)
  })

  it('uses the longer grace period requested by a caller', () => {
    const pending = ref(true)
    const visible = scope.run(() => useDelayedPending(pending, 400))!

    vi.advanceTimersByTime(399)
    expect(visible.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(visible.value).toBe(true)
    pending.value = false
    expect(visible.value).toBe(false)
  })

  it('discards a timer when navigating to a new page scope', () => {
    const previous = scope.run(() => useDelayedPending(() => true))!
    vi.advanceTimersByTime(150)
    scope.stop()
    scope = effectScope()
    const next = scope.run(() => useDelayedPending(() => true))!

    vi.advanceTimersByTime(150)
    expect(previous.value).toBe(false)
    expect(next.value).toBe(false)
    vi.advanceTimersByTime(25)
    expect(next.value).toBe(true)
  })
})
