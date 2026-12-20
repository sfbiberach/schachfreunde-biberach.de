export type ArticleOrder = 'newest' | 'oldest'

interface DatedArticle {
  date?: string | null
  path: string
}

export function parseArticleOrder(value: unknown): ArticleOrder {
  return value === 'oldest' ? 'oldest' : 'newest'
}

export function compareArticleOrder(a: DatedArticle, b: DatedArticle, order: ArticleOrder = 'newest') {
  if (a.date && b.date) {
    const dateOrder = order === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    return dateOrder || a.path.localeCompare(b.path)
  }
  if (a.date || b.date) {
    return a.date ? -1 : 1
  }
  return a.path.localeCompare(b.path)
}
