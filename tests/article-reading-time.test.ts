import type { MarkdownRoot } from '@nuxt/content'
import { describe, expect, it } from 'vitest'
import { estimateArticleReadingMinutes, getArticleReadingProgress } from '../app/utils/articleReadingTime'

describe('article reading time', () => {
  it('uses the same 230 words/minute and nearest-minute rounding as nuxt.com', () => {
    expect(estimateArticleReadingMinutes(undefined)).toBe(1)
    const words = (count: number) => Array.from({ length: count }).fill('Schach').join(' ')
    const value: MarkdownRoot['value'] = [['p', { title: words(1000) }, words(229), ['em', {}, 'Biberach']], ['pre', {}, ['code', {}, words(114)]]]
    expect(estimateArticleReadingMinutes({ value })).toBe(1)
    value.push(['p', {}, 'Weiterlesen'])
    expect(estimateArticleReadingMinutes({ value })).toBe(2)
  })

  it('tracks article progress only while scrolling through the remaining body', () => {
    expect(getArticleReadingProgress({ top: 20, bottom: 2020, height: 2000 }, 1000)).toBe(0)
    expect(getArticleReadingProgress({ top: -450, bottom: 1550, height: 2000 }, 1000)).toBe(0.45)
    expect(getArticleReadingProgress({ top: -1200, bottom: 800, height: 2000 }, 1000)).toBe(1)
    expect(getArticleReadingProgress({ top: 300, bottom: 1100, height: 800 }, 1000)).toBe(0)
    expect(getArticleReadingProgress({ top: 100, bottom: 900, height: 800 }, 1000)).toBe(1)
  })
})
