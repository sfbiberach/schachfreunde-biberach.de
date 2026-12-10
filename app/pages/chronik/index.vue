<script setup lang="ts">
import type { LocationQueryRaw } from 'vue-router'
import type { ArchiveItem } from '~/utils/historicalArchive'
import { parseArticleOrder } from '~/utils/articleOrder'
import { chronicleMilestones } from '~/utils/chronicleMilestones'
import { archiveBatchSize, archiveCardOriginLabel, archiveListWindow, archiveTopics, filterArchive, formatArchiveDate, queryArchiveCollection } from '~/utils/historicalArchive'

definePageMeta({ heroWash: 'overview' })
useSeoMeta({ title: 'Chronik', robots: 'noindex, nofollow' })
const { app: { blogHeaderActions, overviewHero, blogFilters: filterStyle } } = useAppConfig()
const route = useRoute()
const router = useRouter()
const results = useTemplateRef('results')
const topicFilter = useTemplateRef('topicFilter')
const loadAnnouncement = ref('')
const scope = getCurrentScope()

function queryText(key: string) {
  const value = route.query[key]
  return typeof value === 'string' ? value : ''
}

function queryInteger(key: string) {
  const value = queryText(key)
  const number = Number(value)
  return /^\d+$/.test(value) && Number.isSafeInteger(number) && number > 0 ? number : undefined
}

function updateFilters(filters: LocationQueryRaw, replace = false) {
  loadAnnouncement.value = ''
  const location = { query: { ...route.query, kind: undefined, ...filters, page: undefined, limit: undefined } }
  return replace ? router.replace(location) : router.push(location)
}

const order = computed({
  get: () => parseArticleOrder(route.query.order),
  set: value => void updateFilters({ order: value === 'oldest' ? value : undefined }),
})
const year = computed({
  get: () => /^\d{4}$/.test(queryText('year')) ? queryText('year') : 'all',
  set: value => void updateFilters({ year: value === 'all' ? undefined : value }),
})
const search = computed({
  get: () => queryText('q'),
  set: value => void updateFilters({ q: value || undefined }, !!search.value && !!value),
})

const { data: entries } = await useAsyncData('historical-archive:list', async () => {
  const [sources, reports] = await Promise.all([
    queryArchiveCollection('archiveSource').select('path', 'title', 'description', 'date', 'category', 'author', 'authors', 'sourceTitle', 'topics', 'archiveArticle', 'readingMinutes').all(),
    queryArchiveCollection('archiveReport').select('path', 'title', 'description', 'date', 'category', 'readingMinutes').all(),
  ])
  return [
    ...sources.map(item => ({ ...item, kind: 'quellen' as const })),
    ...reports.map(item => ({ ...item, kind: 'berichte' as const })),
  ] satisfies ArchiveItem[]
})

if (import.meta.prerender) {
  if (!entries.value?.some(item => item.kind === 'quellen' && item.archiveArticle)
    || !entries.value.some(item => item.kind === 'berichte')) {
    throw new Error('The archive build must contain original source articles and club reports')
  }
}

const years = computed(() => [
  { label: 'Alle Jahre', value: 'all' },
  ...[...new Set((entries.value ?? []).map(item => item.date.slice(0, 4)))].sort().reverse().map(value => ({ label: value, value })),
])
const topics = computed(() => [
  { label: 'Alle Themen', value: 'all' },
  ...archiveTopics(entries.value ?? []).map(value => ({ label: value, value })),
])
const topic = computed({
  get: () => topics.value.some(item => item.value === queryText('topic')) ? queryText('topic') : 'all',
  set: value => void updateFilters({ topic: value === 'all' ? undefined : value }),
})
const filtered = computed(() => filterArchive(entries.value ?? [], {
  year: year.value === 'all' ? '' : year.value,
  topic: topic.value === 'all' ? '' : topic.value,
  search: search.value,
  order: order.value,
}))
const range = computed(() => archiveListWindow(filtered.value.length, queryInteger('limit'), queryInteger('page')))
const canLoadMore = computed(() => range.value.end < filtered.value.length)
const cards = computed(() => filtered.value.slice(range.value.start, range.value.end).map(item => ({
  path: item.path,
  title: item.title,
  description: item.description,
  date: item.date,
  previewLabel: archiveCardOriginLabel(item),
  previewType: item.kind === 'quellen' && !item.archiveArticle ? 'Quellenhinweis' : undefined,
  previewDate: formatArchiveDate(item.date),
  readingMinutes: item.readingMinutes ?? undefined,
})))
const hasFilters = computed(() => year.value !== 'all' || topic.value !== 'all' || !!search.value)

async function resetFilters(event: MouseEvent) {
  const restoreFocus = event.detail === 0 && document.activeElement === event.currentTarget
  await updateFilters({ year: undefined, topic: undefined, q: undefined })
  await nextTick()
  if (restoreFocus && document.activeElement === document.body) {
    topicFilter.value?.$el?.focus()
  }
}

async function loadMore(event: MouseEvent) {
  const { start, end } = range.value
  const firstNewEntry = filtered.value[end]
  if (!firstNewEntry) {
    return
  }
  const restoreFocus = event.detail === 0 && document.activeElement === event.currentTarget
  const total = filtered.value.length
  const limit = Math.min(end + archiveBatchSize, total) - start
  const location = { query: { ...route.query, limit } }
  const destination = router.resolve(location).fullPath
  const failure = await router.replace(location)
  await nextTick()
  if (failure || !scope?.active || router.currentRoute.value.fullPath !== destination) {
    return
  }
  loadAnnouncement.value = `${limit} von ${total} Beiträgen angezeigt.`
  if (!canLoadMore.value && restoreFocus && document.activeElement === document.body) {
    results.value?.querySelector<HTMLAnchorElement>(`a[href="${CSS.escape(firstNewEntry.path)}"]`)?.focus()
  }
}
</script>

<template>
  <NuxtLayout>
    <UPageHero
      title="Chronik"
      description="Originalberichte aus dem Vereinsblog, den Biberacher Nachrichten und weiteren Quellen."
      :ui="{ ...overviewHero, ...blogHeaderActions }"
    >
      <template #links>
        <BlogSectionLink />
      </template>
    </UPageHero>
    <UContainer>
      <UPageBody>
        <ChronicleTimeline :items="chronicleMilestones" class="mb-12 sm:mb-16" />
        <div class="space-y-8">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 class="type-functional text-2xl font-semibold text-highlighted">
              Beiträge
            </h2>
            <p aria-live="polite" class="text-sm text-muted tabular-nums">
              <span class="sr-only">Gefundene Einträge: </span>{{ filtered.length }}
            </p>
            <span role="status" class="sr-only">{{ loadAnnouncement }}</span>
          </div>
          <ArticleFilterToolbar v-model="order">
            <template #actions>
              <UButton
                v-if="hasFilters"
                :size="filterStyle.size"
                color="neutral"
                variant="ghost"
                square
                aria-label="Filter zurücksetzen"
                icon="i-lucide-x"
                @click="resetFilters"
              />
            </template>
            <template #facets>
              <USelect
                ref="topicFilter"
                v-model="topic"
                :items="topics"
                :size="filterStyle.size"
                :ui="{ ...filterStyle.field, value: topic === 'all' ? filterStyle.emptyValue : undefined }"
                aria-label="Thema"
                class="min-w-0 sm:w-48"
              />
              <USelect
                v-model="year"
                :items="years"
                :size="filterStyle.size"
                :ui="{ ...filterStyle.field, value: year === 'all' ? filterStyle.emptyValue : undefined }"
                aria-label="Jahr"
                class="min-w-0 sm:w-32"
              />
            </template>
            <UInput
              v-model="search"
              :size="filterStyle.size"
              :ui="filterStyle.field"
              type="search"
              aria-label="Chronik durchsuchen"
              placeholder="Chronik durchsuchen"
              icon="i-lucide-search"
              class="w-full min-w-0 sm:w-64"
            />
          </ArticleFilterToolbar>

          <div v-if="cards.length" ref="results">
            <BlogPostsGrid :articles="cards" show-reading-time no-prefetch />
          </div>
          <p v-else role="status" class="py-12 text-center text-muted">
            Keine passenden Beiträge.
          </p>
          <div v-if="canLoadMore" class="flex justify-center [overflow-anchor:none]">
            <UButton label="Mehr laden" color="neutral" variant="outline" @click="loadMore" />
          </div>
        </div>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
