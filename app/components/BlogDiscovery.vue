<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { compareArticleOrder, parseArticleOrder } from '~/utils/articleOrder'

const route = useRoute()
const router = useRouter()
const { config } = useVariant('article')
const appConfig = useAppConfig()
const searchInput = useTemplateRef('searchInput')
useArticleSearchShortcut('/blog', () => searchInput.value?.inputRef)

const filterStyle = appConfig.app.blogFilters

const { data: catalog, error: catalogError, refresh, status } = await useAsyncData('blog-discovery', async () => {
  const [articles, tournaments] = await Promise.all([
    queryCollection('article').where('published', '=', true).select('path', 'title', 'description', 'tournament', 'date', 'authors', 'category', 'readingMinutes').order('date', 'DESC').order('path', 'ASC').all(),
    queryCollection('tournament').where('published', '=', true).select('path', 'title').order('title', 'ASC').all(),
  ])
  const used = new Set(articles.map(article => article.tournament))
  const options = tournaments.map(tournament => ({
    label: tournament.title,
    value: tournament.path.split('/').at(-1)!,
  })).filter(option => used.has(option.value))
  const authorMap = await resolveUserMap(articles.flatMap(article => article.authors || []), {}, appConfig.app.content.userCollection)
  return { articles, options, authors: Object.fromEntries(authorMap) }
})

// Contextual article links may not connect every published report to the first Blog page.
const showLoading = useDelayedPending(() => status.value === 'pending')

if (import.meta.prerender && catalog.value) {
  prerenderRoutes(catalog.value.articles.map(article => article.path))
}

function queryText(key: string) {
  const value = route.query[key]
  return typeof value === 'string' ? value : ''
}

const allCategories = computed(() => config.value.list?.labelAll || 'Alle')
const categories = computed(() => [
  { label: allCategories.value, value: '' },
  ...Object.entries(config.value.categories || {}).map(([value, category]) => ({ label: String(category.label || value), value })),
])
const category = computed(() => queryText('category') === allCategories.value ? '' : queryText('category'))
const tournament = computed(() => queryText('tournament'))
const search = computed(() => queryText('q'))
const order = computed({
  get: () => parseArticleOrder(route.query.order),
  set: value => void updateFilter('order', value === 'oldest' ? value : ''),
})
const tournaments = computed(() => [{ label: 'Turnier auswählen', value: 'all' }, ...(catalog.value?.options || [])])

function updateFilter(key: string, value: string) {
  const query = { ...route.query, [key]: value || undefined, page: undefined, limit: undefined }
  if (key === 'q' && search.value && value) {
    return router.replace({ query })
  }
  return router.push({ query })
}

async function resetFilters(event: MouseEvent) {
  const restoreFocus = event.detail === 0 && document.activeElement === event.currentTarget
  await router.push({ query: { ...route.query, category: undefined, tournament: undefined, q: undefined, page: undefined, limit: undefined } })
  await nextTick()
  if (restoreFocus && document.activeElement === document.body) {
    searchInput.value?.inputRef?.focus()
  }
}

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase('de').normalize('NFC').replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
}

const filtered = computed(() => {
  const needle = normalizeSearch(search.value.trim())
  return (catalog.value?.articles || []).filter(article =>
    (!category.value || article.category === category.value)
    && (!tournament.value || article.tournament === tournament.value)
    && (!needle || normalizeSearch(`${article.title} ${article.description || ''}`).includes(needle)),
  ).sort((a, b) => compareArticleOrder(a, b, order.value))
})
const perPage = computed(() => config.value.list?.itemsPerPage || 12)
function positiveInteger(value: string) {
  const number = Number(value)
  return /^\d+$/.test(value) && Number.isSafeInteger(number) && number > 0 ? number : undefined
}

const legacyPage = computed(() => positiveInteger(queryText('page')))
const page = computed(() => Math.min(legacyPage.value ?? 1, Math.max(1, Math.ceil(filtered.value.length / perPage.value))))
const expanded = computed(() => !legacyPage.value && positiveInteger(queryText('limit')))
const start = computed(() => legacyPage.value ? (page.value - 1) * perPage.value : 0)
const end = computed(() => Math.min(filtered.value.length, legacyPage.value ? page.value * perPage.value : Math.max(perPage.value, expanded.value || 0)))
const visible = computed(() => filtered.value.slice(start.value, end.value))
const canLoadMore = computed(() => end.value < filtered.value.length)
const results = useTemplateRef('results')
const scope = getCurrentScope()
const loadAnnouncement = ref('')

watch(() => route.fullPath, () => {
  loadAnnouncement.value = ''
})

async function loadMore(event: MouseEvent) {
  const firstNewArticle = filtered.value[end.value]
  if (!firstNewArticle) {
    return
  }

  const restoreFocus = event.detail === 0 && document.activeElement === event.currentTarget
  const location = { query: { ...route.query, page: undefined, limit: Math.min(end.value + perPage.value, filtered.value.length) } }
  const destination = router.resolve(location).fullPath
  const failure = await router.replace(location)
  await nextTick()
  if (failure || !scope?.active || router.currentRoute.value.fullPath !== destination || canLoadMore.value) {
    return
  }

  loadAnnouncement.value = 'Alle Beiträge geladen.'
  if (restoreFocus && document.activeElement === document.body) {
    results.value?.querySelector<HTMLAnchorElement>(`a[href="${CSS.escape(firstNewArticle.path)}"]`)?.focus()
  }
}

function rememberPosition() {
  if (router.currentRoute.value.path !== '/blog') {
    return
  }
  const cards = Array.from(results.value?.querySelectorAll<HTMLElement>('article') ?? [])
  const card = cards.find(card => card.getBoundingClientRect().bottom > 80)
  const href = card?.querySelector('a[href^="/blog/article/"]')?.getAttribute('href')
  window.history.replaceState({
    ...window.history.state,
    blogPosition: {
      path: route.fullPath,
      y: window.scrollY,
      href,
      top: card?.getBoundingClientRect().top,
    },
  }, '')
}

onBeforeRouteLeave(() => rememberPosition())
useEventListener('pagehide', rememberPosition)
const positionToRestore = shallowRef<{ path: string, y: number, href?: string, top?: number }>()
onNuxtReady(() => {
  positionToRestore.value = window.history.state?.blogPosition
})

watch([positionToRestore, () => route.fullPath, results], async ([position, path, container]) => {
  // A prerendered Blog initially hydrates without its query parameters.
  if (!position || position.path !== path || !container) {
    return
  }
  positionToRestore.value = undefined
  await document.fonts.ready
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  if (!scope?.active || router.currentRoute.value.fullPath !== path) {
    return
  }
  const link = Array.from(container.querySelectorAll('a[href^="/blog/article/"]'))
    .find(link => link.getAttribute('href') === position.href)
  const card = link?.closest('article')
  const top = card && typeof position.top === 'number'
    ? window.scrollY + card.getBoundingClientRect().top - position.top
    : position.y
  window.scrollTo({ top, behavior: 'instant' })
}, { flush: 'post' })
</script>

<template>
  <div v-if="!catalog && (catalogError || status === 'pending')" class="min-h-48" :aria-busy="status === 'pending'">
    <p role="status" class="text-muted">
      {{ catalogError ? 'Die Beiträge konnten nicht geladen werden.' : showLoading ? 'Beiträge werden geladen …' : '' }}
    </p>
    <UButton variant="link" class="px-0" :loading="showLoading" :disabled="status === 'pending'" @click="refresh()">
      Erneut versuchen
    </UButton>
  </div>
  <div v-else class="space-y-8">
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <h2 class="type-functional text-2xl font-semibold text-highlighted">
        Beiträge
      </h2>
      <span class="text-sm text-muted tabular-nums" aria-live="polite">{{ filtered.length }}</span>
      <span role="status" class="sr-only">{{ loadAnnouncement }}</span>
      <BlogRssButton />
    </div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <ArticleFilterChips
        label="Kategorie"
        :items="categories"
        :selected="category"
        @select="updateFilter('category', $event)"
      />
      <ArticleFilterToolbar v-model="order">
        <USelect
          :size="filterStyle.size"
          :ui="{ ...filterStyle.field, value: tournament ? undefined : filterStyle.emptyValue }"
          :model-value="tournament || 'all'"
          :items="tournaments"
          aria-label="Turnier filtern"
          class="min-w-0 sm:w-52"
          @update:model-value="updateFilter('tournament', $event === 'all' ? '' : $event)"
        >
          <template #item-label="{ item }">
            {{ item.value === 'all' ? 'Ohne Einschränkung' : item.label }}
          </template>
        </USelect>
        <ArticleSearchInput
          ref="searchInput"
          :model-value="search"
          :has-filters="Boolean(category || tournament || search)"
          label="Beiträge nach Titel oder Beschreibung durchsuchen"
          placeholder="Beiträge suchen …"
          class="col-span-2 min-w-0 sm:w-52"
          @update:model-value="updateFilter('q', $event)"
          @reset="resetFilters"
        />
      </ArticleFilterToolbar>
    </div>
    <div v-if="visible.length" ref="results">
      <BlogPostsGrid :articles="visible" :authors="catalog?.authors" show-reading-time />
    </div>
    <p v-else role="status" class="py-12 text-center text-muted">
      {{ config.list?.noResultsMessage }}
    </p>
    <UPagination
      v-if="legacyPage && filtered.length > perPage"
      :page="page"
      :total="filtered.length"
      :items-per-page="perPage"
      class="flex justify-center"
      @update:page="router.push({ query: { ...route.query, page: $event > 1 ? $event : undefined, limit: undefined } })"
    />
    <div v-if="canLoadMore" class="flex justify-center">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        label="Weitere Beiträge laden"
        @click="loadMore"
      />
    </div>
  </div>
</template>
