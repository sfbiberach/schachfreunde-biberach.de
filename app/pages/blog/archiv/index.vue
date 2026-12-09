<script setup lang="ts">
import type { ArchiveItem } from '~/utils/historicalArchive'
import { parseArticleOrder } from '~/utils/articleOrder'
import { archiveCardOriginLabel, filterArchive, formatArchiveDate, queryArchiveCollection } from '~/utils/historicalArchive'

definePageMeta({ heroWash: 'overview' })
useSeoMeta({ title: 'Archiv', robots: 'noindex, nofollow' })
const { app: { overviewHero, blogFilters: filterStyle } } = useAppConfig()
const route = useRoute()
const router = useRouter()
const order = computed({
  get: () => parseArticleOrder(route.query.order),
  set: value => void router.push({ query: { ...route.query, order: value === 'oldest' ? value : undefined } }),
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

const year = ref('all')
const kind = ref('artikel')
const search = ref('')
const page = ref(1)
watch([year, kind, search, order], () => {
  page.value = 1
})

const years = computed(() => [
  { label: 'Alle Jahre', value: 'all' },
  ...[...new Set((entries.value ?? []).map(item => item.date.slice(0, 4)))].sort().reverse().map(value => ({ label: value, value })),
])
const kinds = [
  { label: 'Alle', value: 'all' },
  { label: 'Artikel', value: 'artikel' },
  { label: 'Quellenhinweise', value: 'quellen' },
]
const result = computed(() => filterArchive(entries.value ?? [], {
  year: year.value === 'all' ? '' : year.value,
  kind: kind.value === 'all' ? '' : kind.value,
  search: search.value,
  page: page.value,
  order: order.value,
}))
const cards = computed(() => result.value.entries.map(item => ({
  path: item.path,
  title: item.title,
  description: item.description,
  date: item.date,
  previewLabel: archiveCardOriginLabel(item),
  previewType: item.kind === 'quellen' && !item.archiveArticle ? 'Quellenhinweis' : undefined,
  previewDate: formatArchiveDate(item.date),
  readingMinutes: item.readingMinutes ?? undefined,
})))
const hasFilters = computed(() => year.value !== 'all' || kind.value !== 'artikel' || !!search.value)

function resetFilters() {
  year.value = 'all'
  kind.value = 'artikel'
  search.value = ''
}
</script>

<template>
  <NuxtLayout>
    <UPageHero
      title="Archiv"
      description="Ältere Vereinsberichte und Quellen zur Geschichte der Schachfreunde."
      :ui="overviewHero"
    />
    <UContainer>
      <UPageBody>
        <div class="space-y-8">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <h2 class="type-functional text-2xl font-semibold text-highlighted">
                Archiveinträge
              </h2>
              <p aria-live="polite" class="text-sm text-muted tabular-nums">
                <span class="sr-only">Gefundene Einträge: </span>{{ result.total }}
              </p>
            </div>
            <UButton to="/blog" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">
              Zurück zum Blog
            </UButton>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Art des Archiveintrags" class="flex flex-wrap gap-1">
              <UButton
                v-for="item in kinds"
                :key="item.value"
                :color="filterStyle.category.color"
                :size="filterStyle.size"
                :ui="filterStyle.category.ui"
                v-bind="kind === item.value ? filterStyle.category.active : filterStyle.category.inactive"
                :aria-pressed="kind === item.value"
                :label="item.label"
                @click="kind = item.value"
              />
            </div>
            <div role="group" aria-label="Filtern und sortieren" class="grid w-full min-w-0 grid-cols-[repeat(2,minmax(0,1fr))_auto] items-center gap-2 sm:flex sm:w-auto sm:flex-wrap">
              <USelect
                v-model="year"
                :items="years"
                :size="filterStyle.size"
                :ui="{ ...filterStyle.field, value: year === 'all' ? filterStyle.emptyValue : undefined }"
                aria-label="Jahr"
                class="min-w-0 sm:w-36"
              />
              <ArticleOrderSelect v-model="order" class="min-w-0 sm:shrink-0" />
              <UInput
                v-model="search"
                :size="filterStyle.size"
                :ui="filterStyle.field"
                type="search"
                aria-label="Archiv durchsuchen"
                placeholder="Archiv durchsuchen"
                icon="i-lucide-search"
                class="col-span-2 min-w-0 sm:w-52"
              />
              <div class="flex size-7 shrink-0 items-center justify-center">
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
              </div>
            </div>
          </div>

          <BlogPostsGrid v-if="cards.length" :articles="cards" show-reading-time />
          <p v-else role="status" class="py-12 text-center text-muted">
            Keine passenden Archiveinträge.
          </p>
          <UPagination
            v-if="result.total > result.pageSize"
            v-model:page="page"
            :items-per-page="result.pageSize"
            :total="result.total"
            aria-label="Archivseiten"
            class="flex justify-center"
          />
        </div>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
