<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-30',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/mannschaften',
})

const { data: teams } = await useAsyncData('team-directory', () =>
  queryCollection('team').where('published', '=', true).select('stem', 'path', 'title', 'description', 'league').all().then(entries => entries.sort(compareTeamStems)))

if (import.meta.prerender && teams.value) {
  prerenderRoutes(teams.value.map(team => team.path))
}

const teamGroups = computed(() => [
  { label: 'Erwachsene', entries: (teams.value ?? []).filter(team => !team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
  { label: 'Jugend', entries: (teams.value ?? []).filter(team => team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
].filter(group => group.entries.length))

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Spielbetrieb' })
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
        <section v-for="group in teamGroups" :key="group.label" :aria-label="group.label">
          <h2 class="mb-4 text-2xl font-semibold text-highlighted">
            {{ group.label }}
          </h2>
          <UPageGrid as="ul" class="lg:gap-y-16">
            <li v-for="team in group.entries" :key="team.path" class="min-w-0">
              <UPageCard
                :to="team.path"
                :title="team.title"
                :description="team.description"
                variant="subtle"
                class="h-full"
                :ui="{ container: 'gap-y-1 p-4 sm:p-5', description: 'line-clamp-3' }"
              >
                <template v-if="team.league?.competition" #header>
                  <p class="text-sm text-muted">
                    {{ team.league.competition }}
                  </p>
                </template>
              </UPageCard>
            </li>
          </UPageGrid>
        </section>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
