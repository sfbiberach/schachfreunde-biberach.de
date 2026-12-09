export type ArchiveKind = 'quellen' | 'berichte'

export interface ArchiveItem {
  path: string
  title: string
  description: string
  date: string
  kind: ArchiveKind
  category?: string | null
  author?: string | null
  sourceTitle?: string | null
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

export function archiveSourceLink(url: string, page: number) {
  return `${url}#page=${page}`
}

export function filterArchive(items: ArchiveItem[], { year = '', kind = '', search = '', page = 1 }: {
  year?: string
  kind?: string
  search?: string
  page?: number
} = {}) {
  const words = search.toLocaleLowerCase('de-DE').trim().split(/\s+/).filter(Boolean)
  const filtered = items.filter((item) => {
    const searchable = [item.title, item.description, item.sourceTitle, item.category, item.author].filter(Boolean).join(' ').toLocaleLowerCase('de-DE')
    return (!year || item.date.startsWith(year)) && (!kind || item.kind === kind) && words.every(word => searchable.includes(word))
  }).sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path))
  const currentPage = Math.min(Math.max(1, Math.trunc(page) || 1), Math.ceil(filtered.length / pageSize) || 1)
  return { entries: filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize), total: filtered.length, page: currentPage, pageSize }
}
