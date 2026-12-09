import { describe, expect, it } from 'vitest'
import { compareArticleOrder, parseArticleOrder } from '../app/utils/articleOrder'

describe('article list order', () => {
  const entries = [
    { path: '/b', date: '2010-03' },
    { path: '/a', date: '2010-03' },
    { path: '/older', date: '2009' },
    { path: '/newer', date: '2020-03-16' },
    { path: '/no-date' },
  ]

  it('uses newest first for missing or unknown order values', () => {
    expect(parseArticleOrder(undefined)).toBe('newest')
    expect(parseArticleOrder('ascending')).toBe('newest')
    expect(parseArticleOrder('oldest')).toBe('oldest')
  })

  it('sorts in both directions while keeping shared dates stable and undated articles last', () => {
    expect(entries.toSorted((a, b) => compareArticleOrder(a, b)).map(entry => entry.path))
      .toEqual(['/newer', '/a', '/b', '/older', '/no-date'])
    expect(entries.toSorted((a, b) => compareArticleOrder(a, b, 'oldest')).map(entry => entry.path))
      .toEqual(['/older', '/a', '/b', '/newer', '/no-date'])
  })
})
