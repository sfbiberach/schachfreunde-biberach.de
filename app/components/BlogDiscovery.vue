<script setup lang="ts">
import { useEventListener } from '@vueuse/core'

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
    queryCollection('article').where('published', '=', true).select('path', 'title', 'description', 'tournament', 'date', 'authors', 'category').order('date', 'DESC').all(),
    queryCollection('tournament').where('published', '=', true).select('path', 'title').order('title', 'ASC').all(),
  ])
  const used = new Set(articles.map(article => article.tournament))
  const options = tournaments.map(tournament => ({
    label: tournament.title,
    value: tournament.path.split('/').at(-1)!,
  })).filter(option => used.has(option.value))
  const authorMap = await resolveUserMap(articles.flatMap(article => article.authors || []), {}, appConfig.app.content.userCollection)
  return { articles, options, authors: Object.fromEntries([...authorMap].map(([username, author]) => [username, withBlogAuthorAvatar(author)])) }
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
const tournaments = computed(() => [{ label: 'Turnier auswählen', value: 'all' }, ...(catalog.value?.options || [])])

function updateFilter(key: string, value: string) {
  const query = { ...route.query, [key]: value || undefined, page: undefined }
  if (key === 'q' && search.value && value) {
    return router.replace({ query })
  }
  return router.push({ query })
}

async function resetFilters(event: MouseEvent) {
  const restoreFocus = event.detail === 0 && document.activeElement === event.currentTarget
  await router.push({ query: { ...route.query, category: undefined, tournament: undefined, q: undefined, page: undefined } })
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
  )
})
const perPage = computed(() => config.value.list?.itemsPerPage || 12)
const page = computed(() => Math.min(Math.max(1, Number.parseInt(queryText('page')) || 1), Math.max(1, Math.ceil(filtered.value.length / perPage.value))))
const visible = computed(() => filtered.value.slice((page.value - 1) * perPage.value, page.value * perPage.value))
</script>

<template>
  <div class="space-y-8">
    <div class="flex items-baseline gap-2">
      <h2 class="text-2xl font-semibold text-highlighted">
        Beiträge
      </h2>
      <span class="text-sm text-muted tabular-nums" aria-live="polite">{{ filtered.length }}</span>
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
      <div class="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:w-auto">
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
        <div class="flex items-center gap-2">
          <UTooltip text="RSS-Feed">
            <UButton
              to="/blog/rss.xml"
              target="_blank"
              external
              color="neutral"
              variant="ghost"
              :size="filterStyle.size"
              icon="i-lucide-rss"
              aria-label="RSS-Feed"
              square
            />
          </UTooltip>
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
    <UBlogPosts v-if="visible.length" orientation="horizontal" :ui="{ base: 'sm:grid sm:grid-cols-2 lg:grid-cols-3' }">
      <UBlogPost
        v-for="article in visible"
        :key="article.path"
        :to="article.path"
        :title="article.title"
        :description="article.description"
        :authors="article.authors?.flatMap(username => catalog?.authors[username] ?? [])"
        variant="subtle"
        :ui="{ title: 'line-clamp-2', description: 'line-clamp-3' }"
      >
        <template v-if="article.category" #badge>
          <span class="text-sm text-muted">{{ config.categories?.[article.category]?.label || article.category }}</span>
        </template>
        <template #date>
          <HArticleGridDate :article="article" />
        </template>
      </UBlogPost>
    </UBlogPosts>
    <p v-else role="status" class="py-12 text-center text-muted">
      {{ config.list?.noResultsMessage }}
    </p>
    <UPagination
      v-if="filtered.length > perPage"
      :page="page"
      :total="filtered.length"
      :items-per-page="perPage"
      class="flex justify-center"
      @update:page="router.push({ query: { ...route.query, page: $event > 1 ? $event : undefined } })"
    />
  </div>
</template>
