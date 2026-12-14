<script setup lang="ts">
import type { LeaguePosition } from '~~/shared/types/league'

definePageMeta({
  heroWash: 'overview',
  // A plain header link or browser Back can return here without a query.
  middleware(to, from) {
    if (from.path.startsWith('/mannschaften/')) {
      to.meta.teamTab = from.query.tab
    }
  },
})

const { teamLink } = useTeamLink()
const { data: page } = await usePageContent({
  collection: 'page',
  path: '/mannschaften',
})

const { data: teams } = await useAsyncData('team-directory', () =>
  queryCollection('team').where('published', '=', true).select('stem', 'path', 'title', 'description', 'league').all().then(entries => entries.sort(compareTeamStems)))

if (import.meta.prerender && teams.value) {
  prerenderRoutes(teams.value.map(team => team.path))
}

// Hydrate the prerendered cards first, even when a warm Worker responds immediately.
const weeklyFixturesEnabled = useAppConfig().staging
const { data: positions, execute: loadPositions } = await useFetch('/api/league/positions', {
  server: false,
  immediate: false,
  retry: 0,
  transform: response => response as Record<string, LeaguePosition>,
})
onMounted(() => loadPositions())

// Keep the rank slot stable while loading, including a second line if
// a two-digit position no longer fits at the reader's text size.
const cardUi = {
  container: 'gap-y-1 p-4 sm:p-5',
  description: 'line-clamp-3',
  wrapper: weeklyFixturesEnabled ? '@container' : undefined,
  footer: weeklyFixturesEnabled ? 'min-h-9 @max-[7rem]:min-h-14' : 'min-h-9',
}
const cards = computed(() => (teams.value ?? []).map((team) => {
  const position = positions.value?.[team.path]
  return { ...team, position: position?.season === team.league?.season ? position : undefined }
}))
const teamGroups = computed(() => [
  { label: 'Erwachsene', entries: cards.value.filter(team => !team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
  { label: 'Jugend', entries: cards.value.filter(team => team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
].filter(group => group.entries.length))

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Spielbetrieb', url: '/og/mannschaften.png' })
const overviewHero = useTeamOverviewHero()
const header = computed(() => resolvePageHeader(page.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      v-bind="(header as any)"
      :ui="{ ...header.ui, ...overviewHero }"
    >
      <template v-if="weeklyFixturesEnabled" #links>
        <UButton
          label="Zum Spielplan"
          to="/spielplan"
          icon="i-lucide-calendar-days"
          color="neutral"
          variant="outline"
          size="md"
        />
      </template>
    </UPageHero>

    <UContainer v-if="page">
      <UPageBody>
        <section v-for="group in teamGroups" :key="group.label" :aria-label="group.label">
          <h2 class="type-functional mb-4 text-2xl font-semibold text-highlighted">
            {{ group.label }}
          </h2>
          <UPageGrid as="ul">
            <li v-for="team in group.entries" :key="team.path" class="min-w-0">
              <UPageCard
                :to="teamLink(team.path)"
                :aria-describedby="team.position ? `position-${team.stem}` : undefined"
                :title="team.title"
                :description="team.description"
                variant="subtle"
                class="h-full"
                :ui="cardUi"
              >
                <template v-if="team.league?.competition" #header>
                  <p class="text-sm text-muted">
                    {{ team.league.competition }}
                  </p>
                </template>
                <template v-if="team.league" #footer>
                  <p v-if="team.position" :id="`position-${team.stem}`" class="text-sm font-medium text-toned tabular-nums">
                    <span>{{ formatLeaguePosition(team.position) }}</span>
                    <span class="sr-only"> · nuLiga · Stand: {{ formatLeagueDateTime(team.position.fetchedAt) }}</span>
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
