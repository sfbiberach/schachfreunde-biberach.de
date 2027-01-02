import { describe, expect, it } from 'vitest'
import { scheduleAvailability } from '../app/utils/scheduleAvailability'

const teams = [{ path: 'a', title: '1. Mannschaft' }, { path: 'b', title: '2. Mannschaft' }]
const partial = { incomplete: true, unavailableTeams: ['b'] }

describe('schedule notices', () => {
  it('distinguishes an empty schedule from an unavailable one', () => {
    expect(scheduleAvailability({ incomplete: false, unavailableTeams: [] }, teams)).toBeUndefined()
    expect(scheduleAvailability({ ...partial, unavailableTeams: ['a', 'b'] }, teams)).toContain('nicht verfügbar')
  })
  it('limits partial notices to the affected selection', () => {
    expect(scheduleAvailability(partial, teams)).toContain('2. Mannschaft')
    expect(scheduleAvailability(partial, teams, 'a')).toBeUndefined()
    expect(scheduleAvailability(partial, teams, 'b')).toContain('2. Mannschaft')
  })
  it('warns on historical results without claiming an unaffected selection is stale', () => {
    const stale = { ...partial, staleTeams: ['b'] }
    expect(scheduleAvailability(stale, teams, 'b')).toContain('veraltet')
    expect(scheduleAvailability(stale, teams, 'a')).toBeUndefined()
    expect(scheduleAvailability({ incomplete: true }, teams)).toContain('fehlen')
  })
})
