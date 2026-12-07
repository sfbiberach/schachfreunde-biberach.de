<script setup lang="ts">
definePageMeta({
  heroWash: 'overview',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/turniere',
})

const { data: tournaments } = await useAsyncData('tournament-directory', () =>
  queryCollection('tournament').where('published', '=', true).select('path', 'title', 'description', 'date', 'dateEnd').order('date', 'DESC').order('path', 'ASC').all())

const today = useState('tournament-directory-date', getBerlinDateKey)
onMounted(() => {
  today.value = getBerlinDateKey()
})
const nextTournament = computed(() => findNextTournament(tournaments.value ?? [], today.value))
const directory = computed(() => {
  const entries = tournaments.value ?? []
  const next = nextTournament.value
  return next ? [next, ...entries.filter(tournament => tournament.path !== next.path)] : entries
})

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Veranstaltungen' })
const overviewHero = useAppConfig().app.overviewHero
const header = computed(() => resolvePageHeader(page.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      v-bind="(header as any)"
      :ui="{ ...header.ui, ...overviewHero }"
    />

    <UContainer v-if="page">
      <UPageBody>
        <UPageGrid v-if="directory.length" as="ul" aria-label="Turniere">
          <li v-for="tournament in directory" :key="tournament.path" class="min-w-0">
            <UPageCard
              class="h-full"
              :to="tournament.path"
              :title="tournament.title"
              :description="tournament.description"
              :as="{ title: 'h2' }"
              variant="subtle"
              :ui="{
                container: 'gap-y-1 p-4 sm:p-5',
              }"
            >
              <template v-if="tournament.date" #header>
                <div class="flex items-start gap-2 text-sm text-muted wrap-anywhere">
                  <UIcon name="i-lucide-calendar" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <HArticleGridDate :article="tournament" />
                </div>
              </template>
            </UPageCard>
          </li>
        </UPageGrid>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
