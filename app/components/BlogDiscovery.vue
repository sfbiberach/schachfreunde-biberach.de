<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { compareArticleOrder, parseArticleOrder } from '~/utils/articleOrder'

const route = useRoute()
const router = useRouter()
const { config } = useVariant('article')
const appConfig = useAppConfig()
const searchInput = useTemplateRef('searchInput')
const categoryGroup = useTemplateRef('categoryGroup')
useEventListener('keydown', (event: KeyboardEvent) => {
  if (router.currentRoute.value.path !== '/blog' || event.key !== '/' || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return
  }
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"], [role="dialog"], dialog, [role="menu"]'))) {
    return
  }
  if (document.querySelector('dialog[open], [role="dialog"][data-state="open"], [role="dialog"][aria-modal="true"]')) {
    return
  }
  const input = searchInput.value?.inputRef
  if (!input?.getClientRects().length) {
    return
  }
  event.preventDefault()
  input.focus()
})

const filterStyle = appConfig.app.blogFilters

const { data: catalog } = await useAsyncData('blog-discovery', async () => {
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
    categoryGroup.value?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus()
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
  <div class="space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <h2 class="type-functional text-2xl font-semibold text-highlighted">
          Beiträge
        </h2>
        <span class="text-sm text-muted tabular-nums" aria-live="polite">{{ filtered.length }}</span>
        <span role="status" class="sr-only">{{ loadAnnouncement }}</span>
        <UTooltip text="RSS-Feed öffnen">
          <UButton
            to="/blog/rss.xml"
            target="_blank"
            external
            color="neutral"
            variant="ghost"
            :size="filterStyle.size"
            icon="i-lucide-rss"
            aria-label="RSS-Feed öffnen"
            square
            class="shrink-0"
          />
        </UTooltip>
      </div>
      <ArticleOrderSelect v-model="order" />
    </div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div ref="categoryGroup" role="group" aria-label="Kategorie" class="flex flex-wrap gap-1">
        <UButton
          v-for="item in categories"
          :key="item.value"
          :color="filterStyle.category.color"
          :size="filterStyle.size"
          :ui="filterStyle.category.ui"
          v-bind="category === item.value ? filterStyle.category.active : filterStyle.category.inactive"
          :aria-pressed="category === item.value"
          :label="item.label"
          @click="updateFilter('category', item.value)"
        />
      </div>
      <div class="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:w-auto">
        <USelect
          :size="filterStyle.size"
          :ui="{ ...filterStyle.field, value: tournament ? undefined : filterStyle.emptyValue }"
          :model-value="tournament || 'all'"
          :items="tournaments"
          aria-label="Turnier filtern"
          class="col-span-2 min-w-0 sm:w-52"
          @update:model-value="updateFilter('tournament', $event === 'all' ? '' : $event)"
        >
          <template #item-label="{ item }">
            {{ item.value === 'all' ? 'Ohne Einschränkung' : item.label }}
          </template>
        </USelect>
        <UInput
          ref="searchInput"
          :size="filterStyle.size"
          :ui="filterStyle.field"
          :model-value="search"
          type="search"
          icon="i-lucide-search"
          placeholder="Beiträge suchen …"
          aria-label="Beiträge nach Titel oder Beschreibung durchsuchen"
          class="min-w-0 sm:w-52"
          aria-keyshortcuts="/"
          @update:model-value="updateFilter('q', String($event))"
        >
          <template #trailing>
            <UKbd aria-hidden="true" value="/" />
          </template>
        </UInput>
        <div class="flex size-7 shrink-0 items-center justify-center">
          <UTooltip v-if="category || tournament || search" text="Filter zurücksetzen">
            <UButton
              :size="filterStyle.size"
              color="neutral"
              variant="ghost"
              square
              aria-label="Filter zurücksetzen"
              icon="i-lucide-x"
              @click="resetFilters"
            />
          </UTooltip>
        </div>
      </div>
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
