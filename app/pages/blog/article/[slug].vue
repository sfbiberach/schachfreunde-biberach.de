<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

definePageMeta({ heroWash: 'detail' })

const route = useRoute()
const { data: page } = await useAsyncData(
  () => `published-article:${route.path}`,
  () => queryCollection('article').path(route.path).where('published', '=', true).first(),
)
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Artikel nicht gefunden', fatal: true })
}
const { has } = useVariant('article')
const hasSurround = has('surround')
const { data: authors } = await useAsyncData(
  () => `blog-byline:${route.path}`,
  async () => (await resolveUsers(page.value?.authors ?? [], {}, useAppConfig().app.content.userCollection)).map(withBlogAuthorAvatar),
)
usePageSeo(page)
useSiteOgImage(page, { kind: 'article' })

const { data: tournament } = await useAsyncData(
  `tournament:${page.value?.tournament}`,
  async () => {
    if (!page.value?.tournament) {
      return null
    }
    return queryCollection('tournament')
      .where('path', 'LIKE', `%${page.value.tournament}`)
      .first()
  },
  { watch: [() => page.value?.tournament] },
)

const { data: articleSeries } = await useAsyncData(
  () => `article-series:${page.value?.path ?? route.path}`,
  async () => {
    const current = page.value
    const scope = articleSeriesScope(current)
    if (!current?.tournament || !scope || !current.published) {
      return resolveArticleSeries(current, [])
    }

    const query = queryCollection('article')
      .where('tournament', '=', current.tournament)
      .where('published', '=', true)
    const candidates = await (scope.season === null
      ? query.where('seriesAcrossEditions', '=', true)
      : query.where('seriesSeason', '=', scope.season))
      .select('path', 'title', 'tournament', 'seriesSeason', 'seriesAcrossEditions', 'date', 'published')
      .all()

    return resolveArticleSeries(current, candidates)
  },
  { deep: false },
)

const tournamentLink = computed(() => tournament.value?.path)
const tournamentTitle = computed(() => tournament.value?.title)
const seriesItems = computed<DropdownMenuItem[]>(() => (articleSeries.value ?? []).map(entry => ({
  label: entry.title,
  ...(entry.current
    ? { type: 'label', slot: 'current', class: 'min-h-11 font-normal' }
    : { to: entry.path }),
})))

const fullSeriesDate = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'long',
  timeZone: 'UTC',
})
const seriesDates = computed(() => (articleSeries.value ?? []).map(({ date }) => ({
  iso: date,
  short: formatArticleSeriesDate(date),
  full: fullSeriesDate.format(new Date(date)),
})))
</script>

<template>
  <BlogArticleDetail
    v-if="page"
    :page="page"
    :authors="authors ?? undefined"
    :tournament-link="tournamentLink"
    :tournament-title="tournamentTitle"
    :series-items="seriesItems"
    :series-dates="seriesDates"
  >
    <template v-if="hasSurround" #related>
      <BlogRelatedArticles :page="page" />
    </template>
  </BlogArticleDetail>
</template>
