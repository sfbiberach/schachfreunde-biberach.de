import { describe, expect, it } from 'vitest'
import { getNextTraining } from '../app/utils/training'

const schedule = { weekday: 5, youthTime: '18:00', adultTime: '20:15' }

describe('next training in Berlin time', () => {
  it.each([
    ['2026-12-04T19:15:59Z', '2026-12-04'],
    ['2026-12-04T19:16:00Z', '2026-12-11'],
    ['2026-12-04T23:00:00Z', '2026-12-11'],
    ['2027-03-26T19:15:00Z', '2027-03-26'],
    ['2027-03-26T19:16:00Z', '2027-04-02'],
    ['2027-04-02T18:15:59Z', '2027-04-02'],
    ['2027-04-02T18:16:00Z', '2027-04-09'],
  ])('selects %s using the configured cutoff', (now, expected) => {
    expect(getNextTraining(schedule, new Date(now))?.date).toBe(expected)
  })
})
