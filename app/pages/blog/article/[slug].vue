<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { articleReadingProgressKey, estimateArticleReadingMinutes } from '~/utils/articleReadingTime'

definePageMeta({ heroWash: 'detail' })

const route = useRoute()
const { data: page, error: pageError } = await useAsyncData(
  () => `published-article:${route.path}`,
  () => queryCollection('article').path(route.path).where('published', '=', true).first(),
)
checkPageLoad(pageError.value)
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

const articleBody = useTemplateRef<HTMLElement>('articleBody')
const readingMinutes = computed(() => page.value?.readingMinutes ?? estimateArticleReadingMinutes(page.value?.body))
provide(articleReadingProgressKey, { target: articleBody, minutes: readingMinutes })
</script>

<template>
  <ArticleDetailLayout v-if="page" :page="page" collection="article" :copy-body="articleBody">
    <div ref="articleBody" class="blog-reading-body">
      <ContentRenderer :value="page" />
    </div>

    <template v-if="authors?.length" #authors>
      <UUser
        v-for="(author, index) in authors"
        :key="index"
        v-bind="author"
      />
    </template>
    <template #metadata>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted max-sm:flex-col max-sm:items-start">
        <div v-if="page.category || tournamentLink" class="flex min-w-0 max-w-full items-center gap-2 sm:contents">
          <ULink
            v-if="page.category" :to="{ path: '/blog', query: { category: page.category } }"
            class="inline-flex items-center font-medium text-primary hover:text-highlighted hover:underline max-sm:min-h-11"
          >
            {{ page.category }}
          </ULink>
          <div v-if="tournamentLink" class="flex min-w-0 max-w-full items-center">
            <span v-if="page.category" aria-hidden="true" class="me-2 shrink-0">·</span>
            <ULink
              :to="tournamentLink"
              class="inline-flex min-w-0 items-center font-medium max-sm:wrap-anywhere text-primary hover:text-highlighted hover:underline max-sm:min-h-11"
            >
              {{ tournamentTitle }}
            </ULink>
            <UDropdownMenu
              v-if="seriesItems.length"
              :items="seriesItems"
              :content="{ align: 'end', sideOffset: 6, collisionPadding: 12 }"
              :ui="{
                content: 'w-[calc(100vw-1.5rem)] sm:w-80',
                item: 'min-h-11 items-center px-2.5',
                itemLabel: 'whitespace-normal wrap-break-word',
                itemDescription: 'text-xs text-muted',
                label: 'px-2.5',
                itemTrailing: 'shrink-0',
              }"
            >
              <UButton
                type="button"
                icon="i-lucide-chevron-down"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="page?.seriesSeason ? `Berichte der Serie ${page.seriesSeason}` : 'Turnierberichte'"
                class="shrink-0 justify-center max-sm:min-h-11 max-sm:min-w-11"
              />

              <template #current-label>
                <span aria-current="page">{{ page?.title }}</span>
              </template>
              <template #item-description="{ index }">
                <time v-if="seriesDates[index]" :datetime="seriesDates[index].iso">
                  <span aria-hidden="true">{{ seriesDates[index].short }}</span>
                  <span class="sr-only">{{ seriesDates[index].full }}</span>
                </time>
              </template>
              <template #current-description="{ index }">
                <time v-if="seriesDates[index]" :datetime="seriesDates[index].iso">
                  <span aria-hidden="true">{{ seriesDates[index].short }}</span>
                  <span class="sr-only">{{ seriesDates[index].full }}</span>
                </time>
              </template>
              <template #current-trailing>
                <UIcon name="i-lucide-check" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              </template>
            </UDropdownMenu>
          </div>
        </div>
        <div class="flex items-center gap-2 sm:contents">
          <span v-if="page.date" class="inline-flex items-center gap-2">
            <span v-if="page.category || tournamentLink" aria-hidden="true" class="hidden sm:inline">·</span>
            <time :datetime="page.date">{{ fullSeriesDate.format(new Date(page.date)) }}</time>
          </span>
          <span class="inline-flex items-center gap-2">
            <span v-if="page.category || tournamentLink || page.date" aria-hidden="true" :class="{ 'hidden sm:inline': !page.date }">·</span>
            <span>{{ readingMinutes }} Min. Lesezeit</span>
          </span>
        </div>
      </div>
    </template>
    <template v-if="hasSurround" #related>
      <BlogRelatedArticles :page="page" />
    </template>
    <template #reading-aside>
      <aside class="sticky top-(--ui-header-height) hidden self-start pt-4 xl:block" aria-label="Lesefortschritt">
        <BlogReadingProgress :target="articleBody" :reading-minutes="readingMinutes" />
      </aside>
    </template>
    <template #reading-tools>
      <BlogReadingProgress
        :target="articleBody"
        :reading-minutes="readingMinutes"
        class="xl:hidden"
        standalone
      />
    </template>
  </ArticleDetailLayout>
</template>
