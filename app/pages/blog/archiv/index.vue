<script setup lang="ts">
import type { ArchiveItem } from '~/utils/historicalArchive'

definePageMeta({ heroWash: 'overview' })
useSeoMeta({ title: 'Historisches Archiv', robots: 'noindex, nofollow' })

const { data: entries } = await useAsyncData('historical-archive:list', async () => {
  const [sources, reports] = await Promise.all([
    queryCollection('archiveSource').select('path', 'title', 'description', 'date', 'category', 'author', 'sourceTitle').all(),
    queryCollection('archiveReport').select('path', 'title', 'description', 'date', 'category').all(),
  ])
  return [
    ...sources.map(item => ({ ...item, kind: 'quellen' as const })),
    ...reports.map(item => ({ ...item, kind: 'berichte' as const })),
  ] satisfies ArchiveItem[]
})
if (import.meta.prerender) {
  prerenderRoutes((entries.value ?? []).map(item => item.path))
}

const year = ref('')
const kind = ref('')
const search = ref('')
const page = ref(1)
watch([year, kind, search], () => {
  page.value = 1
})

const years = computed(() => [
  { label: 'Alle Jahre', value: '' },
  ...[...new Set((entries.value ?? []).map(item => item.date.slice(0, 4)))].sort().reverse().map(value => ({ label: value, value })),
])
const kinds = [
  { label: 'Alle Arten', value: '' },
  { label: 'Quellenhinweise', value: 'quellen' },
  { label: 'Vereinsberichte', value: 'berichte' },
]
const result = computed(() => filterArchive(entries.value ?? [], {
  year: year.value,
  kind: kind.value,
  search: search.value,
  page: page.value,
}))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      title="Historisches Archiv"
      description="Frühere Vereinsberichte und Quellen zur Geschichte der Schachfreunde."
      :ui="useAppConfig().app.overviewHero"
    />
    <UContainer>
      <UPageBody>
        <UButton to="/blog" color="neutral" variant="link" icon="i-lucide-arrow-left" class="self-start px-0">
          Zurück zum Blog
        </UButton>
        <div class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <UFormField label="Archiv durchsuchen">
            <UInput v-model="search" type="search" placeholder="Titel oder Stichwort" icon="i-lucide-search" class="w-full" />
          </UFormField>
          <UFormField label="Jahr">
            <USelect v-model="year" :items="years" class="w-full" />
          </UFormField>
          <UFormField label="Art">
            <USelect v-model="kind" :items="kinds" class="w-full" />
          </UFormField>
        </div>

        <p aria-live="polite" class="text-sm text-muted">
          {{ result.total }} {{ result.total === 1 ? 'Eintrag' : 'Einträge' }}
        </p>

        <ul v-if="result.entries.length" class="divide-y divide-default border-y border-default">
          <li v-for="item in result.entries" :key="item.path" class="flex flex-col gap-2 py-4">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <time :datetime="item.date">{{ formatArchiveDate(item.date) }}</time>
              <UBadge color="neutral" variant="subtle" size="sm">
                {{ item.kind === 'quellen' ? 'Quellenhinweis' : 'Vereinsbericht' }}
              </UBadge>
              <span v-if="item.category">{{ item.category }}</span>
            </div>
            <ULink :to="item.path" class="w-fit font-semibold text-highlighted hover:underline">
              {{ item.title }}
            </ULink>
            <p class="max-w-prose text-sm text-muted">
              {{ item.description }}
            </p>
          </li>
        </ul>
        <p v-else class="rounded-md border border-default px-4 py-6 text-muted">
          Keine passenden Archiveinträge.
        </p>
        <UPagination
          v-if="result.total > result.pageSize"
          v-model:page="page"
          :items-per-page="result.pageSize"
          :total="result.total"
          aria-label="Archivseiten"
        />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
