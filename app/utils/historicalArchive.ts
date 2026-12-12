import type { CollectionQueryBuilder, Collections, PageCollectionItemBase } from '@nuxt/content'
import type { ArticleOrder } from './articleOrder'
import { compareArticleOrder } from './articleOrder'

export type ArchiveKind = 'quellen' | 'berichte'

export interface ArchiveItem {
  path: string
  title: string
  description: string
  date: string
  kind: ArchiveKind
  readingMinutes?: number | null
  archiveArticle?: boolean | null
  category?: string | null
  author?: string | null
  authors?: string[] | null
  sourceTitle?: string | null
  topics?: string[] | null
}

interface ArchiveCollectionRows {
  archiveSource: PageCollectionItemBase & Pick<ArchiveItem, 'date' | 'author' | 'authors' | 'category' | 'topics' | 'archiveArticle' | 'readingMinutes'> & {
    sourceTitle: string
    issuePath?: string | null
    sourceUrl?: string | null
    sourcePage?: number
    sourceEndPage?: number
  }
  archiveReport: Omit<Collections['article'], 'date'> & { date: string }
}

// Nuxt intentionally generates no archive collection types for production.
// Keep the staging-only types at the boundary, and never query outside staging.
export function queryArchiveCollection<K extends keyof ArchiveCollectionRows>(collection: K) {
  if (!useAppConfig().archiveEnabled) {
    throw createError({ statusCode: 404, statusMessage: 'Archiv nicht verfügbar' })
  }
  const query = queryCollection as unknown as (name: K) => CollectionQueryBuilder<ArchiveCollectionRows[K]>
  return query(collection)
}

const longDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: 'UTC' })
const monthDate = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const legacyPageSize = 12
const archiveInitialCount = 18
export const archiveBatchSize = 24

export function formatArchiveDate(value: string) {
  const date = value.slice(0, 10)
  if (date.length === 4) {
    return date
  }
  return date.length === 7 ? monthDate.format(new Date(date)) : longDate.format(new Date(date))
}

export function archiveSourceLink(url: string, page?: number) {
  return page ? `${url}#page=${page}` : url
}

type ArchiveListEntry = Pick<ArchiveItem, 'path' | 'title' | 'description' | 'date' | 'kind' | 'archiveArticle'>

function isReadableArchiveArticle(item: ArchiveListEntry) {
  return item.kind === 'berichte' || item.archiveArticle === true
}

export function archiveArticleSurround(items: ArchiveListEntry[], path: string) {
  const articles = items.filter(isReadableArchiveArticle).sort((a, b) => compareArticleOrder(a, b))
  const index = articles.findIndex(item => item.path === path)
  const neighbours = index < 0 ? [] : [articles[index - 1], articles[index + 1]]
  return [neighbours[0], neighbours[1]].map(item => item
    ? { path: item.path, title: item.title, description: item.description }
    : null)
}

export function archiveOriginLabel(item: Pick<ArchiveItem, 'kind' | 'sourceTitle'>) {
  if (item.kind === 'berichte') {
    return 'Vereinsblog'
  }
  const title = item.sourceTitle?.trim()
  if (title?.includes('Biberacher Nachrichten')) {
    return 'Biberacher Nachrichten'
  }
  if (title?.includes('Newsletter W\u00FCrttemberg')) {
    return 'Newsletter W\u00FCrttemberg'
  }
  if (title?.includes('Unterl\u00E4nder Schachtage')) {
    return 'Unterl\u00E4nder Schachtage'
  }
  return title || 'Quelle'
}

// Cards show provenance, not a full citation. The detail page keeps the source label and page range.
export function archiveCardOriginLabel(item: Pick<ArchiveItem, 'kind' | 'sourceTitle'>) {
  const title = archiveOriginLabel(item)
  if (title.startsWith('Schachzeitung des Schachverbands')) {
    return 'Schachzeitung Württemberg'
  }
  return title.split(/\s+·\s+|,\s*(?=(?:Ausgabe|Nr\.|S\.|Seite)\s)/i, 1)[0]?.trim() || 'Quelle'
}

export function archiveSourceAuthors(item: Pick<ArchiveItem, 'author' | 'authors'>) {
  return item.authors?.length ? item.authors : item.author ? [item.author] : []
}

const nonEditorialCategories = new Set(['Vereinsarchiv', 'Veranstaltermeldung'])

function entryTopics(item: Pick<ArchiveItem, 'category' | 'topics'>) {
  return [
    ...(item.category && !nonEditorialCategories.has(item.category) ? [item.category] : []),
    ...(item.topics ?? []).map(topic => topic.trim()).filter(Boolean),
  ]
}

export function archiveTopics(items: Pick<ArchiveItem, 'category' | 'topics'>[]) {
  return [...new Set(items.flatMap(entryTopics))].sort((a, b) => a.localeCompare(b, 'de-DE'))
}

export const archiveTopicGroups = [
  { label: 'Jugend', value: 'jugend' },
  { label: 'Mannschaft', value: 'mannschaften' },
  { label: 'Verein', value: 'verein' },
]

export function archiveLegacyTopicLabel(topic: string) {
  return topic === 'turniere' ? 'Turniere' : topic === 'vereinsleben' ? 'Vereinsleben' : undefined
}

function archiveTopicMatches(item: ArchiveItem, topic: string) {
  const values = entryTopics(item)
  const isMatch = (pattern: RegExp) => values.some(value => pattern.test(value))
  const teams = isMatch(/mannschaft|liga\b|kreisklasse|bezirksklasse|^[a-d]-klasse$|aufstieg|team-cup/iu)
  const youth = isMatch(/jugend|schulschach/iu)
  const tournaments = isMatch(/turnier|meisterschaft|pokal|cup|open|schachtage|blitz|schnellschach|schach-sommer|simultanschach|schach960/iu)
  if (topic === 'mannschaften') {
    return teams
  }
  if (topic === 'jugend') {
    return youth
  }
  if (topic === 'turniere') {
    return tournaments
  }
  const clubLife = isMatch(/^(?:vereinsfest|vereinsabend|vereinsjubiläum|vereinsgeschichte|hauptversammlung|schachtraining|taktiktraining|trainerfortbildung)$/iu)
  if (topic === 'vereinsleben') {
    return clubLife || (!teams && !youth && !tournaments && (item.category === 'Verein' || item.category === 'Vereinsarchiv'))
  }
  if (topic === 'verein') {
    return clubLife || (!teams && !youth)
  }
  // Old links can still select a detailed topic without listing all tags as chips.
  return values.includes(topic)
}

export function filterArchive(items: ArchiveItem[], { year = '', kind = '', topic = '', search = '', order = 'newest' }: {
  year?: string
  kind?: string
  topic?: string
  search?: string
  order?: ArticleOrder
} = {}) {
  const words = search.toLocaleLowerCase('de-DE').trim().split(/\s+/).filter(Boolean)
  return items.filter((item) => {
    const searchable = [item.title, item.description, item.sourceTitle, item.category, ...archiveSourceAuthors(item), ...(item.topics ?? [])].filter(Boolean).join(' ').toLocaleLowerCase('de-DE')
    const isArticle = isReadableArchiveArticle(item)
    const matchesKind = !kind || (kind === 'artikel' ? isArticle : item.kind === kind && (kind !== 'quellen' || !isArticle))
    return (!year || item.date.startsWith(year)) && matchesKind && (!topic || archiveTopicMatches(item, topic)) && words.every(word => searchable.includes(word))
  }).sort((a, b) => compareArticleOrder(a, b, order))
}

export function archiveListWindow(total: number, limit?: number, legacyPage?: number, jump?: { index: number, before?: number }) {
  if (jump && jump.index >= 0 && jump.index < total) {
    return {
      start: Math.max(0, jump.index - (jump.before ?? 0)),
      end: Math.min(total, jump.index + (limit ?? archiveInitialCount)),
    }
  }
  const page = Math.min(legacyPage ?? 1, Math.max(1, Math.ceil(total / legacyPageSize)))
  const start = (page - 1) * legacyPageSize
  const end = start + Math.min(total - start, limit ?? (legacyPage ? legacyPageSize : archiveInitialCount))
  return { start, end }
}
