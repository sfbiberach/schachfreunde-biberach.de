<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-30',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/turniere',
})

const { data: tournaments } = await useAsyncData('tournament-directory', () =>
  queryCollection('tournament').where('published', '=', true).select('path', 'title', 'description', 'date', 'dateEnd', 'location', 'header').order('date', 'DESC').order('path', 'ASC').all())

const today = useState('tournament-directory-date', getBerlinDateKey)
onMounted(() => {
  today.value = getBerlinDateKey()
})
const highlighted = computed(() => findNextTournament(tournaments.value ?? [], today.value))
const highlightLinks = computed(() => (highlighted.value?.header?.links ?? []).flatMap(link =>
  typeof link.to === 'string' && typeof link.label === 'string'
    ? [{ to: link.to, label: link.label, target: link.target }]
    : [],
))
const remaining = computed(() => (tournaments.value ?? []).filter(tournament => tournament.path !== highlighted.value?.path))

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
        <section v-if="highlighted" aria-labelledby="next-tournament-heading" class="rounded-xl border border-primary/20 bg-primary/5 p-5 sm:p-7">
          <p class="mb-2 text-sm font-medium text-primary">
            Nächstes Turnier
          </p>
          <h2 id="next-tournament-heading" class="mb-2 text-2xl font-semibold text-highlighted sm:text-3xl">
            {{ highlighted.title }}
          </h2>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <HArticleGridDate :article="highlighted" />
            <span v-if="highlighted.location?.name">{{ highlighted.location.name }}</span>
          </div>
          <p v-if="highlighted.description" class="mt-3 max-w-prose text-toned">
            {{ highlighted.description }}
          </p>
          <div class="mt-4 flex flex-wrap gap-2">
            <UButton :to="highlighted.path" label="Zum Turnier" trailing-icon="i-lucide-arrow-right" />
            <UButton
              v-for="link in highlightLinks"
              :key="link.to"
              :to="link.to"
              :label="link.label"
              :target="link.target"
              color="neutral"
              variant="outline"
            />
          </div>
        </section>
        <section v-if="remaining.length" aria-labelledby="tournament-list-heading">
          <h2 id="tournament-list-heading" class="mb-4 text-2xl font-semibold text-highlighted">
            {{ highlighted ? 'Weitere Turniere' : 'Turniere im Überblick' }}
          </h2>
          <ul class="grid gap-3 sm:grid-cols-2">
            <li v-for="tournament in remaining" :key="tournament.path" class="min-w-0">
              <UPageCard
                :to="tournament.path"
                :title="tournament.title"
                :description="tournament.description"
                variant="subtle"
                class="h-full"
                :ui="{ container: 'gap-y-1 p-4 sm:p-5', description: 'line-clamp-3' }"
              >
                <template v-if="tournament.date || tournament.location?.name" #header>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                    <HArticleGridDate v-if="tournament.date" :article="tournament" />
                    <span v-if="tournament.location?.name">{{ tournament.location.name }}</span>
                  </div>
                </template>
              </UPageCard>
            </li>
          </ul>
        </section>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
