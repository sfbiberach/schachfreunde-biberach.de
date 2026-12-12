import { describe, expect, it } from 'vitest'
import { archiveArticleSurround, archiveBatchSize, archiveCardOriginLabel, archiveLegacyTopicLabel, archiveListWindow, archiveOriginLabel, archiveSourceAuthors, archiveSourceLink, archiveTopicGroups, archiveTopics, filterArchive, formatArchiveDate } from '../app/utils/historicalArchive'
import { archiveSourceSchema, isArchiveBuild } from '../scripts/historical-archive'

const source = {
  title: 'SYNTHETISCHER TESTQUELLENHINWEIS',
  description: 'Unveröffentlichte Testdaten.',
  date: '1899-07',
  sourceTitle: 'Erfundene Testausgabe',
  sourceUrl: 'https://example.invalid/synthetic-mock.pdf',
  sourcePage: 12,
}

describe('historical archive', () => {
  it('keeps archive card provenance short without changing the full source citation', () => {
    const newsletter = { kind: 'quellen' as const, sourceTitle: 'Schachzeitung des Schachverbands Württemberg, Ausgabe 6/2023, S. 131' }
    expect(archiveCardOriginLabel(newsletter)).toBe('Schachzeitung Württemberg')
    expect(archiveOriginLabel(newsletter)).toBe(newsletter.sourceTitle)
    expect(archiveCardOriginLabel({ ...newsletter, sourceTitle: 'Turnierbulletin, S. 24' })).toBe('Turnierbulletin')
    expect(archiveCardOriginLabel({ ...newsletter, sourceTitle: 'Biberacher Nachrichten, Ausgabe vom 13. März 2003, S. 6' })).toBe('Biberacher Nachrichten')
  })

  it('only activates for an explicitly selected non-production staging build', () => {
    expect(isArchiveBuild('staging', 'staging/archive', '1')).toBe(true)
    expect(isArchiveBuild('staging', 'staging/archive')).toBe(false)
    expect(isArchiveBuild('staging', 'main', '1')).toBe(false)
    expect(isArchiveBuild(undefined, 'staging/archive', '1')).toBe(false)
    expect(isArchiveBuild('staging', undefined)).toBe(true)
    expect(isArchiveBuild('staging', 'codex/schach-staging')).toBe(false)
    expect(isArchiveBuild('staging', 'main')).toBe(false)
    expect(isArchiveBuild('production', 'codex/schach-staging')).toBe(false)
    expect(isArchiveBuild(undefined, 'codex/schach-staging')).toBe(false)
  })

  it('keeps publication date precision and does not invent an author', () => {
    expect(archiveSourceSchema.parse(source)).not.toHaveProperty('author')
    expect(formatArchiveDate('1899')).toBe('1899')
    expect(formatArchiveDate('1899-07')).toBe('Juli 1899')
    expect(formatArchiveDate('1899-07-12')).toBe('12. Juli 1899')
  })

  it('requires a valid source pointer and appends the one-based page number', () => {
    expect(archiveSourceLink(source.sourceUrl, 12)).toBe('https://example.invalid/synthetic-mock.pdf#page=12')
    expect(archiveSourceSchema.safeParse({ ...source, sourceUrl: 'https://example.invalid/test.pdf#page=9' }).success).toBe(false)
    expect(archiveSourceSchema.safeParse({ ...source, sourceUrl: 'http://example.invalid/test.pdf' }).success).toBe(false)
    expect(archiveSourceSchema.safeParse({ ...source, sourcePage: 0 }).success).toBe(false)
    expect(archiveSourceSchema.safeParse({ ...source, sourcePage: undefined }).success).toBe(false)
    expect(archiveSourceSchema.safeParse({ ...source, sourceEndPage: 11 }).success).toBe(false)
    expect(archiveSourceSchema.safeParse({ ...source, sourceEndPage: 14 }).success).toBe(true)
    const htmlSource = 'https://example.invalid/synthetic-mock.html'
    expect(archiveSourceSchema.safeParse({ ...source, sourceUrl: htmlSource, sourcePage: undefined }).success).toBe(true)
    expect(archiveSourceLink(htmlSource)).toBe(htmlSource)
  })

  it('allows a notice to point only to a local issue or its section and never hides a full article', () => {
    const issuePath = '/chronik/quellen/ausgabe-2012-12-18#_3-mannschaft-b-klasse'
    expect(archiveSourceSchema.parse({ ...source, issuePath }).issuePath).toBe(issuePath)
    expect(archiveSourceSchema.safeParse({ ...source, issuePath, archiveArticle: true }).success).toBe(false)
    for (const target of ['https://example.invalid', '/chronik/quellen/other', '/chronik/quellen/ausgabe-2009-01-22/../other']) {
      expect(archiveSourceSchema.safeParse({ ...source, issuePath: target }).success).toBe(false)
    }
  })

  it('keeps a readable article with a print citation, but never a source notice without a URL', () => {
    const printCitation = { ...source, sourceUrl: undefined }
    expect(archiveSourceSchema.safeParse(printCitation).success).toBe(false)
    expect(archiveSourceSchema.safeParse({ ...printCitation, archiveArticle: true }).success).toBe(true)
  })

  it('lists editorial topics and combines topic, year, and search independently of provenance', () => {
    const catalogue = [
      { ...source, path: '/issue', date: '2013-04-22', category: 'Vereinsarchiv', topics: ['Jugendschach', 'Blitz am Freitag'], kind: 'quellen' as const },
      { ...source, path: '/post', date: '2013-08-01', category: 'Jugendschach', kind: 'berichte' as const },
      { ...source, path: '/older', date: '1997-08-01', category: 'Verein', topics: ['Jugendschach'], kind: 'quellen' as const },
    ]
    expect(archiveTopics(catalogue)).toEqual(['Blitz am Freitag', 'Jugendschach', 'Verein'])
    expect(filterArchive(catalogue)).toHaveLength(3)
    expect(filterArchive(catalogue, { topic: 'Jugendschach', year: '2013' }).map(item => item.path)).toEqual(['/post', '/issue'])
    expect(filterArchive(catalogue, { topic: 'Jugendschach', year: '2013', search: 'Blitz' }).map(item => item.path)).toEqual(['/issue'])
  })

  it('groups detailed topics without losing combined membership or exact text search', () => {
    const catalogue = [
      { ...source, path: '/junior', category: 'Vereinsarchiv', topics: ['Jugendvereinsmeisterschaft'], kind: 'quellen' as const },
      { ...source, path: '/team', category: 'Vereinsarchiv', topics: ['Mannschaftspokal'], kind: 'quellen' as const },
      { ...source, path: '/life', category: 'Verein', topics: ['Vereinsjubiläum'], kind: 'quellen' as const },
      { ...source, path: '/open', category: 'Turnier', topics: ['Schach-Sommer'], kind: 'quellen' as const },
    ]
    expect(archiveTopicGroups.map(item => item.label)).toEqual(['Jugend', 'Mannschaft', 'Verein'])
    expect(archiveLegacyTopicLabel('turniere')).toBe('Turniere')
    expect(archiveLegacyTopicLabel('vereinsleben')).toBe('Vereinsleben')
    expect(filterArchive(catalogue, { topic: 'verein' }).map(item => item.path)).toEqual(['/life', '/open'])
    expect(filterArchive(catalogue, { topic: 'jugend' }).map(item => item.path)).toEqual(['/junior'])
    expect(filterArchive(catalogue, { topic: 'turniere' }).map(item => item.path)).toEqual(['/junior', '/open', '/team'])
    expect(filterArchive(catalogue, { topic: 'mannschaften' }).map(item => item.path)).toEqual(['/team'])
    expect(filterArchive(catalogue, { topic: 'vereinsleben' }).map(item => item.path)).toEqual(['/life'])
    expect(filterArchive(catalogue, { topic: 'Mannschaftspokal' }).map(item => item.path)).toEqual(['/team'])
    expect(filterArchive(catalogue, { search: 'Jugendvereinsmeisterschaft' }).map(item => item.path)).toEqual(['/junior'])
  })

  it('distinguishes readable archive articles from retained source notices', () => {
    const catalogue = [
      { ...source, path: '/source', kind: 'quellen' as const },
      { ...source, path: '/reconstructed', kind: 'quellen' as const, archiveArticle: true },
      { ...source, path: '/original', kind: 'berichte' as const },
    ]
    expect(filterArchive(catalogue, { kind: 'artikel' }).map(item => item.path)).toEqual(['/original', '/reconstructed'])
    expect(filterArchive(catalogue, { kind: 'quellen' }).map(item => item.path)).toEqual(['/source'])
  })

  it('labels provenance separately from whether the entry is readable', () => {
    expect(archiveOriginLabel({ kind: 'berichte' })).toBe('Vereinsblog')
    expect(archiveOriginLabel({ kind: 'quellen', sourceTitle: 'Vereinsbericht in den Biberacher Nachrichten, S. 9' })).toBe('Biberacher Nachrichten')
  })

  it('shows only supplied author names and supports multiple archive bylines', () => {
    expect(archiveSourceAuthors({})).toEqual([])
    expect(archiveSourceAuthors({ author: 'A' })).toEqual(['A'])
    expect(archiveSourceAuthors({ authors: ['A', 'B'] })).toEqual(['A', 'B'])
    expect(archiveSourceSchema.parse({ ...source, authors: ['A', 'B'] }).authors).toEqual(['A', 'B'])
  })

  it('links only readable neighbours in the same stable order as the archive list', () => {
    const catalogue = [
      { ...source, path: '/first', date: '1900', kind: 'berichte' as const },
      { ...source, path: '/notice', date: '1900', kind: 'quellen' as const },
      { ...source, path: '/middle', kind: 'quellen' as const, archiveArticle: true },
      { ...source, path: '/last', date: '1800', kind: 'berichte' as const },
    ]
    expect(archiveArticleSurround(catalogue, '/middle').map(item => item?.path ?? null)).toEqual(['/first', '/last'])
    expect(archiveArticleSurround(catalogue, '/first').map(item => item?.path ?? null)).toEqual([null, '/middle'])
    expect(archiveArticleSurround(catalogue, '/last').map(item => item?.path ?? null)).toEqual(['/middle', null])
    expect(archiveArticleSurround(catalogue, '/notice')).toEqual([null, null])
  })

  it('searches and filters the whole archive before paginating, with a stable chronological order', () => {
    const catalogue = Array.from({ length: 15 }, (_, index) => ({
      ...source,
      title: `Test ${index}`,
      topics: index === 14 ? ['Schnellschach'] : [],
      path: `/chronik/quellen/${String(index).padStart(2, '0')}`,
      date: index === 14 ? '1901' : source.date,
      kind: 'quellen' as const,
    }))
    expect(filterArchive(catalogue)[0]?.date).toBe('1901')
    expect(filterArchive(catalogue, { order: 'oldest' })[0]?.date).toBe(source.date)
    expect(filterArchive(catalogue, { search: 'test 14', year: '1901', kind: 'quellen' })[0]?.title).toBe('Test 14')
    expect(filterArchive(catalogue, { search: 'schnellschach' })).toHaveLength(1)
    expect(filterArchive(catalogue, { kind: 'berichte' })).toHaveLength(0)
  })

  it('loads eighteen initially, adds twenty-four, and preserves old page offsets', () => {
    const first = archiveListWindow(100)
    expect(first).toEqual({ start: 0, end: 18 })
    expect(archiveListWindow(100, first.end + archiveBatchSize)).toEqual({ start: 0, end: 42 })
    expect(archiveListWindow(43, 66)).toEqual({ start: 0, end: 43 })
    expect(archiveListWindow(100, undefined, 2)).toEqual({ start: 12, end: 24 })
    expect(archiveListWindow(100, 36, 2)).toEqual({ start: 12, end: 48 })
    expect(archiveListWindow(15, undefined, 100)).toEqual({ start: 12, end: 15 })
    expect(archiveListWindow(0, undefined, 100)).toEqual({ start: 0, end: 0 })
  })
})

it('jumps to a year boundary without mounting the catalogue before it', () => {
  expect(archiveListWindow(611, undefined, undefined, { index: 247 })).toEqual({ start: 247, end: 265 })
  expect(archiveListWindow(611, 42, undefined, { index: 247, before: 24 })).toEqual({ start: 223, end: 289 })
  expect(archiveListWindow(611, undefined, 2, { index: 610, before: 24 })).toEqual({ start: 586, end: 611 })
  expect(archiveListWindow(611, undefined, undefined, { index: 4, before: 24 })).toEqual({ start: 0, end: 22 })
})
