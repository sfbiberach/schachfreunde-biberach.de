export interface ArticleSeriesEntry {
  path?: string | null
  title?: string | null
  tournament?: string | null
  seriesSeason?: number | null
  date?: string | Date | null
  published?: boolean | null
}

interface ArticleSeriesLink {
  path: string
  title: string
}

interface ArticleSeriesNeighbors {
  previous: ArticleSeriesLink | null
  next: ArticleSeriesLink | null
}

function utcDay(value?: string | Date | null) {
  if (!value) {
    return null
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

export function resolveArticleSeries(
  article: ArticleSeriesEntry | null | undefined,
  candidates: ArticleSeriesEntry[],
  now = new Date(),
): ArticleSeriesNeighbors {
  const empty = { previous: null, next: null }
  if (!article?.path || !article.tournament || !article.seriesSeason || !article.published) {
    return empty
  }

  const today = now.toISOString().slice(0, 10)
  const entries = candidates.flatMap((candidate) => {
    const date = utcDay(candidate.date)
    if (!candidate.published || !candidate.path || !candidate.title || !date || date > today
      || candidate.tournament !== article.tournament || candidate.seriesSeason !== article.seriesSeason) {
      return []
    }

    return [{ date, path: candidate.path, title: candidate.title }]
  }).sort((a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path))

  const position = entries.findIndex(entry => entry.path === article.path)
  if (position === -1) {
    return empty
  }

  function link(entry?: ArticleSeriesLink): ArticleSeriesLink | null {
    return entry ? { path: entry.path, title: entry.title } : null
  }

  return { previous: link(entries[position - 1]), next: link(entries[position + 1]) }
}
