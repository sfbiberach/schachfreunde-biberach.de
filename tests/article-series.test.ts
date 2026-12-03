import type { ArticleSeriesEntry } from '../app/utils/resolveArticleSeries'
import { describe, expect, it } from 'vitest'
import { formatArticleSeriesDate, resolveArticleSeries } from '../app/utils/resolveArticleSeries'

const now = new Date('2026-08-22T00:00:00Z')
const tournament = 'biberacher-schach-sommer'

function report(path: string, date: string, overrides: Partial<ArticleSeriesEntry> = {}) {
  return { path, title: path, date, tournament, seriesSeason: 2026, published: true, ...overrides }
}

const first = report('/first', '2026-08-09')
const second = report('/second', '2026-08-14')
const third = report('/third', '2026-08-21')
const past = report('/previous-season', '2025-08-29', { seriesSeason: 2025 })

describe('article series navigation', () => {
  it('navigates to chronological reports in the same explicitly marked tournament and season', () => {
    const entries = [
      third,
      past,
      report('/announcement', '2026-08-13', { seriesSeason: undefined }),
      report('/other-tournament', '2026-08-13', { tournament: 'other' }),
      report('/draft', '2026-08-13', { published: false }),
      report('/scheduled', '2026-08-23'),
      first,
      second,
    ]

    expect(resolveArticleSeries(second, entries, now)).toEqual([
      { path: first.path, title: first.title, date: first.date, current: false },
      { path: second.path, title: second.title, date: second.date, current: true },
      { path: third.path, title: third.title, date: third.date, current: false },
    ])
  })

  it('returns no links for older standalone, unpublished or not yet available articles', () => {
    const future = report('/future', '2026-08-23')
    const entries = [first, second, third, past, future]
    const noLinks: unknown[] = []

    expect(resolveArticleSeries(past, entries, now)).toEqual(noLinks)
    expect(resolveArticleSeries({ ...second, published: false }, entries, now)).toEqual(noLinks)
    expect(resolveArticleSeries(future, entries, now)).toEqual(noLinks)
    expect(resolveArticleSeries(report('/unmarked', '2026-08-12', { seriesSeason: undefined }), entries, now)).toEqual(noLinks)
  })

  it('keeps links bounded and uses UTC publication and path to break date ties', () => {
    const lateLocal = report('/z', '2026-08-22T23:30:00-03:00')
    const sameDay = report('/z-tie', '2026-08-21')
    const entries = [sameDay, lateLocal, third, first]

    const ordered = [first.path, third.path, sameDay.path]
    expect(resolveArticleSeries(first, entries, now).map(entry => entry.path)).toEqual(ordered)
    expect(resolveArticleSeries(third, entries, now).map(entry => entry.path)).toEqual(ordered)
    expect(resolveArticleSeries(sameDay, entries, now).filter(entry => entry.current).map(entry => entry.path)).toEqual([sameDay.path])
  })
})

describe('article series date label', () => {
  it('shows the publication year and preserves the calendar day', () => {
    expect(formatArticleSeriesDate('2026-08-14')).toBe('14. Aug. 2026')
    expect(formatArticleSeriesDate('2025-08-14')).toBe('14. Aug. 2025')
    expect(formatArticleSeriesDate('2024-12-31')).toMatch(/^31\. .+ 2024$/)
  })
})
