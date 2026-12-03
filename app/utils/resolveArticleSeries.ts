export interface ArticleSeriesEntry {
  path?: string | null
  title?: string | null
  tournament?: string | null
  seriesSeason?: number | null
  seriesAcrossEditions?: boolean | null
  date?: string | Date | null
  published?: boolean | null
}

export function articleSeriesScope(article: ArticleSeriesEntry | null | undefined) {
  if (!article || Boolean(article.seriesSeason) === Boolean(article.seriesAcrossEditions)) {
    return null
  }

  return article.seriesSeason ? { season: article.seriesSeason } : { season: null }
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
): { path: string, title: string, date: string, current: boolean }[] {
  const scope = articleSeriesScope(article)
  if (!article?.path || !article.tournament || !scope || !article.published) {
    return []
  }

  const today = now.toISOString().slice(0, 10)
  const entries = candidates.flatMap((candidate) => {
    const date = utcDay(candidate.date)
    const candidateScope = articleSeriesScope(candidate)
    if (!candidate.published || !candidate.path || !candidate.title || !date || date > today
      || candidate.tournament !== article.tournament || !candidateScope || candidateScope.season !== scope.season) {
      return []
    }

    return [{ date, path: candidate.path, title: candidate.title }]
  }).sort((a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path))

  if (entries.length < 2 || !entries.some(entry => entry.path === article.path)) {
    return []
  }

  return entries.map(({ path, title, date }) => ({ path, title, date, current: path === article.path }))
}

const seriesDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatArticleSeriesDate(date: string) {
  return seriesDateFormatter.format(new Date(date))
}
