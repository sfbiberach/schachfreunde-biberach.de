<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-30',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/turniere',
})

const { data: tournaments } = await useAsyncData('tournament-directory', () =>
  queryCollection('tournament').where('published', '=', true).select('path', 'title', 'description', 'date', 'dateEnd', 'location').order('date', 'DESC').order('path', 'ASC').all())

const today = useState('tournament-directory-date', getBerlinDateKey)
onMounted(() => {
  today.value = getBerlinDateKey()
})
const highlighted = computed(() => findNextTournament(tournaments.value ?? [], today.value))
const directory = computed(() => {
  const entries = tournaments.value ?? []
  const next = highlighted.value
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
        <UPageGrid v-if="directory.length" as="ul" class="lg:gap-y-16" aria-label="Turniere">
          <li v-for="tournament in directory" :key="tournament.path" class="min-w-0">
            <UPageCard
              class="h-full"
              :to="tournament.path"
              :title="tournament.title"
              :description="tournament.description"
              :as="{ title: 'h2' }"
              variant="subtle"
              :highlight="tournament.path === highlighted?.path"
              :ui="{
                root: tournament.path === highlighted?.path ? 'ring-1 ring-primary/35 has-[>a:focus-visible]:ring-primary' : undefined,
                container: 'gap-y-1 p-4 sm:p-5',
              }"
            >
              <template v-if="tournament.date || tournament.location?.name" #header>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <HArticleGridDate v-if="tournament.date" :article="tournament" />
                  <span v-if="tournament.location?.name">{{ tournament.location.name }}</span>
                </div>
              </template>
            </UPageCard>
          </li>
        </UPageGrid>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
