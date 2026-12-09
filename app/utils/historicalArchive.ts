import type { CollectionQueryBuilder, Collections, PageCollectionItemBase } from '@nuxt/content'

export type ArchiveKind = 'quellen' | 'berichte'

export interface ArchiveItem {
  path: string
  title: string
  description: string
  date: string
  kind: ArchiveKind
  archiveArticle?: boolean | null
  category?: string | null
  author?: string | null
  sourceTitle?: string | null
  topics?: string[] | null
}

interface ArchiveCollectionRows {
  archiveSource: PageCollectionItemBase & Pick<ArchiveItem, 'date' | 'author' | 'category' | 'topics' | 'archiveArticle'> & {
    sourceTitle: string
    sourceUrl: string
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
const pageSize = 12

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

export function filterArchive(items: ArchiveItem[], { year = '', kind = '', search = '', page = 1 }: {
  year?: string
  kind?: string
  search?: string
  page?: number
} = {}) {
  const words = search.toLocaleLowerCase('de-DE').trim().split(/\s+/).filter(Boolean)
  const filtered = items.filter((item) => {
    const searchable = [item.title, item.description, item.sourceTitle, item.category, item.author, ...(item.topics ?? [])].filter(Boolean).join(' ').toLocaleLowerCase('de-DE')
    const isArticle = item.kind === 'berichte' || item.archiveArticle === true
    const matchesKind = !kind || (kind === 'artikel' ? isArticle : item.kind === kind && (kind !== 'quellen' || !isArticle))
    return (!year || item.date.startsWith(year)) && matchesKind && words.every(word => searchable.includes(word))
  }).sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path))
  const currentPage = Math.min(Math.max(1, Math.trunc(page) || 1), Math.ceil(filtered.length / pageSize) || 1)
  return { entries: filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize), total: filtered.length, page: currentPage, pageSize }
}
