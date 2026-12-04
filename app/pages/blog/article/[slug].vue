<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { articleReadingProgressKey, estimateArticleReadingMinutes } from '~/utils/articleReadingTime'

const { data: page } = await usePageContent({
  collection: 'article',
})
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Artikel nicht gefunden', fatal: true })
}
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

const route = useRoute()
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

const { config } = useVariant('article')
const articleBody = useTemplateRef<HTMLElement>('articleBody')
const readingMinutes = computed(() => estimateArticleReadingMinutes(page.value?.body))
provide(articleReadingProgressKey, { target: articleBody, minutes: readingMinutes })

if (import.meta.client) {
  watch(
    [() => page.value?.category, config],
    ([category, cfg]) => {
      const color = category ? cfg?.categories?.[category]?.color : undefined
      usePrimaryColor(color)
    },
    { immediate: true },
  )
}
</script>

<template>
  <BlogArticleLayout v-if="page" :page="page">
    <div ref="articleBody" class="blog-reading-body">
      <ContentRenderer :value="page" />
    </div>

    <template #header>
      <div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        <BlogArticleActions
          :body="articleBody"
          :title="page.title ?? ''"
          :path="page.path"
        />
      </div>
    </template>

    <template #metadata>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <HCategory v-if="page.category" :category="page.category" />
        <time v-if="page.date" :datetime="page.date">{{ fullSeriesDate.format(new Date(page.date)) }}</time>
        <span>{{ readingMinutes }} Min. Lesezeit</span>
        <div v-if="tournamentLink" class="flex max-w-full">
          <UFieldGroup v-if="seriesItems.length" class="max-w-full">
            <UButton
              :to="tournamentLink"
              icon="i-ph-trophy"
              variant="ghost"
              size="sm"
              color="neutral"
              class="min-w-0 text-left max-sm:min-h-11"
              :ui="{ label: 'whitespace-normal wrap-break-word' }"
              :label="tournamentTitle"
            />
            <UDropdownMenu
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
          </UFieldGroup>
          <UButton
            v-else
            :to="tournamentLink"
            icon="i-ph-trophy"
            variant="ghost"
            size="sm"
            class="max-sm:min-h-11"
            color="neutral"
          >
            {{ tournamentTitle }}
          </UButton>
        </div>
      </div>
    </template>
  </BlogArticleLayout>
</template>
