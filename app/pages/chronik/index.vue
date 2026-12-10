<script setup lang="ts">
import type { LocationQueryRaw } from 'vue-router'
import type { ArchiveItem } from '~/utils/historicalArchive'
import { parseArticleOrder } from '~/utils/articleOrder'
import { chronicleMilestones } from '~/utils/chronicleMilestones'
import { archiveBatchSize, archiveCardOriginLabel, archiveListWindow, archiveTopicGroups, archiveTopics, filterArchive, formatArchiveDate, queryArchiveCollection } from '~/utils/historicalArchive'

definePageMeta({ heroWash: 'overview' })
useSeoMeta({ title: 'Chronik', robots: 'noindex, nofollow' })
const { app: { overviewHero, blogFilters: filterStyle } } = useAppConfig()
const route = useRoute()
const router = useRouter()
const results = useTemplateRef<HTMLElement>('results')
const resultWindow = useTemplateRef<HTMLElement>('resultWindow')
const topicFilter = useTemplateRef('topicFilter')
const searchInput = useTemplateRef('searchInput')
const timeline = chronicleMilestones.toReversed()
useArticleSearchShortcut('/chronik', () => searchInput.value?.inputRef)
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
  const location = { query: { ...route.query, kind: undefined, ...filters, page: undefined, before: undefined, limit: undefined } }
  return replace ? router.replace(location) : router.push(location)
}

const order = computed({
  get: () => parseArticleOrder(route.query.order),
  set: value => void updateFilters({ order: value === 'oldest' ? value : undefined }),
})
const search = computed({
  get: () => queryText('q'),
  set: value => void updateFilters({ q: value || undefined, year: undefined }, !!search.value && !!value),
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

const topics = computed(() => {
  const current = queryText('topic')
  const legacy = current && !archiveTopicGroups.some(item => item.value === current) && archiveTopics(entries.value ?? []).includes(current)
  return [
    { label: 'Alle Themen', value: 'all' },
    ...archiveTopicGroups,
    ...(legacy ? [{ label: current, value: current }] : []),
  ]
})
const topic = computed({
  get: () => topics.value.some(item => item.value === queryText('topic')) ? queryText('topic') : 'all',
  set: value => void updateFilters({ topic: value === 'all' ? undefined : value, year: undefined }),
})
const filtered = computed(() => filterArchive(entries.value ?? [], {
  topic: topic.value === 'all' ? '' : topic.value,
  search: search.value,
  order: order.value,
}))
const years = computed(() => [
  ...[...new Set(filtered.value.map(item => item.date.slice(0, 4)))].sort().reverse().map(value => ({ label: value, value })),
])
const year = computed({
  get: () => years.value.find(item => item.value === queryText('year'))?.value,
  set: value => void jumpToYear(value),
})
const jumpIndex = computed(() => filtered.value.findIndex(item => item.date.slice(0, 4) === year.value))
const range = computed(() => archiveListWindow(
  filtered.value.length,
  queryInteger('limit'),
  queryInteger('page'),
  jumpIndex.value >= 0 ? { index: jumpIndex.value, before: queryInteger('before') } : undefined,
))
const canLoadEarlier = computed(() => jumpIndex.value >= 0 && range.value.start > 0)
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
const hasFilters = computed(() => !!year.value || topic.value !== 'all' || !!search.value)

async function jumpToYear(value?: string) {
  const requestedYear = value ?? ''
  const failure = await updateFilters({ year: requestedYear || undefined })
  await nextTick()
  if (failure || !scope?.active || queryText('year') !== requestedYear || !requestedYear || !resultWindow.value) {
    return
  }
  resultWindow.value.focus({ preventScroll: true })
  resultWindow.value.scrollIntoView({ block: 'start', behavior: 'instant' })
  loadAnnouncement.value = `Beiträge ab ${requestedYear} angezeigt.`
}

async function loadEarlier(event: MouseEvent) {
  const { start } = range.value
  const entry = filtered.value[start]
  if (!entry || !canLoadEarlier.value) {
    return
  }
  const restoreFocus = event.detail === 0 && document.activeElement === event.currentTarget
  const findLink = () => results.value?.querySelector<HTMLAnchorElement>(`a[href="${CSS.escape(entry.path)}"]`)
  const offset = findLink()?.getBoundingClientRect().top
  const before = jumpIndex.value - Math.max(0, start - archiveBatchSize)
  const location = { query: { ...route.query, before } }
  const destination = router.resolve(location).fullPath
  const failure = await router.replace(location)
  await nextTick()
  if (failure || !scope?.active || router.currentRoute.value.fullPath !== destination) {
    return
  }
  const anchor = findLink()
  if (anchor && offset !== undefined) {
    window.scrollBy({ top: anchor.getBoundingClientRect().top - offset, behavior: 'instant' })
  }
  if (!canLoadEarlier.value && restoreFocus && document.activeElement === document.body) {
    anchor?.focus({ preventScroll: true })
  }
  loadAnnouncement.value = `${start - range.value.start} Beiträge davor hinzugefügt.`
}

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
  const limit = Math.min(end + archiveBatchSize, total) - (jumpIndex.value >= 0 ? jumpIndex.value : start)
  const location = { query: { ...route.query, limit } }
  const destination = router.resolve(location).fullPath
  const failure = await router.replace(location)
  await nextTick()
  if (failure || !scope?.active || router.currentRoute.value.fullPath !== destination) {
    return
  }
  loadAnnouncement.value = `${range.value.end - range.value.start} von ${total} Beiträgen angezeigt.`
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
      :ui="overviewHero"
    >
      <template #links>
        <DetailPageLink label="Blog" to="/blog" icon="i-ph-newspaper" />
      </template>
    </UPageHero>
    <UContainer>
      <UPageBody>
        <ChronicleTimeline :items="timeline" class="mb-12 sm:mb-16" />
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
            <template #facets>
              <USelectMenu
                ref="topicFilter"
                v-model="topic"
                :items="topics"
                value-key="value"
                :search-input="{ 'placeholder': 'Themen suchen …', 'aria-label': 'Themen suchen' }"
                :size="filterStyle.size"
                :ui="{ ...filterStyle.field, value: topic === 'all' ? filterStyle.emptyValue : undefined }"
                aria-label="Thema"
                class="min-w-0 sm:w-44"
              />
              <USelect
                v-model="year"
                :items="years"
                :size="filterStyle.size"
                :ui="filterStyle.field"
                placeholder="Jahr wählen"
                aria-label="Zum Jahr springen"
                class="min-w-0 sm:w-32"
              />
            </template>
            <UInput
              ref="searchInput"
              v-model="search"
              :size="filterStyle.size"
              :ui="{ ...filterStyle.field, base: [filterStyle.field.base, '[&::-webkit-search-cancel-button]:appearance-none'], trailing: 'pe-1' }"
              type="search"
              aria-label="Chronik durchsuchen"
              aria-keyshortcuts="/"
              placeholder="Chronik durchsuchen"
              icon="i-lucide-search"
              class="w-full min-w-0"
            >
              <template #trailing>
                <UTooltip v-if="hasFilters" text="Filter zurücksetzen">
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    square
                    aria-label="Filter zurücksetzen"
                    icon="i-lucide-x"
                    @click="resetFilters"
                  />
                </UTooltip>
                <UKbd v-else aria-hidden="true" value="/" class="me-1" />
              </template>
            </UInput>
          </ArticleFilterToolbar>

          <div
            v-if="cards.length"
            ref="resultWindow"
            tabindex="-1"
            role="region"
            aria-label="Chronik-Beiträge"
            class="scroll-mt-24 space-y-6 focus:outline-none"
          >
            <div v-if="canLoadEarlier" class="flex justify-center">
              <UButton label="Mehr davor laden" color="neutral" variant="outline" @click="loadEarlier" />
            </div>
            <div ref="results">
              <BlogPostsGrid :articles="cards" show-reading-time no-prefetch />
            </div>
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
