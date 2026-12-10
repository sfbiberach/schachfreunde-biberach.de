import { expect, it } from 'vitest'
import { chronicleMilestones } from '../app/utils/chronicleMilestones'
import { archivePrerenderRoutes } from '../scripts/historical-archive'

it('orders sourced Chronicle milestones from oldest to newest without repeating destinations', () => {
  const routes = new Set(archivePrerenderRoutes())
  const years = chronicleMilestones.map(item => item.year)
  expect(years).toEqual(years.toSorted((a, b) => a - b))
  expect(new Set(chronicleMilestones.map(item => item.path)).size).toBe(chronicleMilestones.length)
  expect(chronicleMilestones.every(item => routes.has(item.path))).toBe(true)
})
