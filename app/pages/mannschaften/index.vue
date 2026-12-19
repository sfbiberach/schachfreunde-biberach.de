<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import type { LeagueDirectoryEntry } from '~~/shared/types/league'
import { currentLeagueSeason } from '~~/shared/constants/league'

interface Directory {
  positions: Record<string, LeagueDirectoryEntry>
  games: WeekFixture[]
  season: string
  complete?: boolean
}

definePageMeta({
  heroWash: 'overview',
  // A plain header link or browser Back can return here without a query.
  middleware(to, from) {
    if (from.path.startsWith('/mannschaften/')) {
      to.meta.teamTab = from.query.tab
    }
  },
})

const fixturesUrl = '/api/league/positions?fixtures=1'

// Start the cache-only read alongside Nuxt Content. Static builds stay score-free.
const initial = useState<Directory | null>('team-directory-preview', () => null)
const preview = import.meta.server && !import.meta.prerender
  ? $fetch<Directory>('/api/league/positions?fixtures=cached', { retry: 0 }).catch(() => null)
  : null
const { teamLink } = useTeamLink()
const [{ data: page }, { data: teams }] = await Promise.all([
  usePageContent({ collection: 'page', path: '/mannschaften' }),
  useAsyncData('team-directory', () =>
    queryCollection('team').where('published', '=', true).select('stem', 'path', 'title', 'league').all().then(entries => entries.sort(compareTeamStems))),
])

if (import.meta.prerender && teams.value) {
  prerenderRoutes(teams.value.map(team => team.path))
}

if (preview) {
  // Limit the additional wait even when the KV binding is slow.
  initial.value = await Promise.race([preview, new Promise<null>(resolve => setTimeout(resolve, 15, null))])
  useResponseHeader('Cache-Control').value = 'private, no-store'
}

// Hydrate exactly the HTML snapshot, then refresh without clearing it on error.
const directory = shallowRef(initial.value)
const needsRefresh = !directory.value?.complete
if (needsRefresh) {
  useHead({ link: [{ rel: 'preload', as: 'fetch', href: fixturesUrl, crossorigin: 'anonymous' }] })
}
const { data: fresh, execute: loadDirectory, status } = await useFetch<Directory>(fixturesUrl, {
  deep: false,
  server: false,
  immediate: false,
  retry: 0,
})
onMounted(async () => {
  initial.value = null
  if (!needsRefresh && directory.value?.season === currentLeagueSeason()) {
    return
  }
  await loadDirectory()
  const response = fresh.value
  const season = currentLeagueSeason()
  if (directory.value?.season !== season) {
    directory.value = null
  }
  if (response?.season === season && (response.games.length || Object.keys(response.positions).length)) {
    directory.value = { season, positions: response.positions, games: response.games }
  }
})

const rankedTeams = computed(() => (teams.value ?? []).map((team) => {
  const position = directory.value?.positions[team.path]
  return position && position.season === team.league?.season
    ? { ...team, position, summary: position.summary }
    : { ...team, position: undefined, summary: undefined }
}))
const hasRecentResults = computed(() => rankedTeams.value.some(team => team.summary?.recent.length))
const teamGroups = computed(() => [
  { label: 'Erwachsene', wide: true, entries: rankedTeams.value.filter(team => !team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
  { label: 'Jugend', wide: false, entries: rankedTeams.value.filter(team => team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
].filter(group => group.entries.length))

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Spielbetrieb' })
const overviewHero = useTeamOverviewHero()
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
        <TeamFixtureTimeline
          :games="directory?.games ?? []"
          :season="directory?.season"
          :pending="needsRefresh && (status === 'idle' || status === 'pending')"
          class="mb-12 sm:mb-16"
        />
        <div class="grid gap-8 lg:grid-cols-3">
          <section
            v-for="group in teamGroups"
            :key="group.label"
            :aria-label="group.label"
            class="flex min-w-0 flex-col"
            :class="{ 'lg:col-span-2': group.wide }"
          >
            <h2 class="type-functional mb-4 text-2xl font-semibold text-highlighted">
              {{ group.label }}
            </h2>
            <UCard variant="subtle" class="flex flex-1 flex-col" :ui="{ body: 'flex flex-1 p-0 sm:p-0' }">
              <ul class="grid flex-1 auto-rows-fr sm:grid-cols-2" :class="{ 'lg:grid-cols-1': !group.wide }">
                <li
                  v-for="team in group.entries"
                  :key="team.path"
                  class="@container min-w-0 border-default not-first:border-t sm:even:border-s sm:nth-2:border-t-0"
                  :class="{ 'lg:even:border-s-0 lg:nth-2:border-t': !group.wide }"
                >
                  <ULink
                    :to="teamLink(team.path)"
                    :aria-labelledby="team.stem"
                    :aria-describedby="`league-${team.stem}`"
                    class="group flex h-full flex-wrap items-center gap-2 px-3 py-4 text-start hover:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @xs:gap-3 @xs:p-5"
                  >
                    <span class="min-w-0 flex-1 wrap-anywhere @max-[17rem]:basis-full">
                      <span :id="team.stem" class="block font-semibold text-highlighted group-hover:text-primary">{{ team.title }}</span>
                      <span :id="`league-${team.stem}`" class="mt-1 block text-sm text-muted">
                        {{ team.league?.competition }}
                        <span v-if="team.position" class="sr-only">
                          · {{ team.position.rank }}. Platz von {{ team.position.total }} Teams
                          <template v-if="team.summary">
                            · {{ team.summary.played }} {{ team.summary.played === 1 ? 'Spiel' : 'Spiele' }}
                            <template v-if="team.summary.recent.length">
                              · Zuletzt, ältestes Spiel zuerst: {{ team.summary.recent.map(result => leagueOutcomeBadges[result].label).join(', ') }}
                            </template>
                          </template>
                          · nuLiga · Stand: {{ formatLeagueDateTime(team.position.fetchedAt) }}
                        </span>
                      </span>
                    </span>
                    <span aria-hidden="true" class="min-w-18 shrink-0 text-end tabular-nums @max-[17rem]:me-auto @max-[17rem]:text-start">
                      <span v-if="team.position" class="block font-semibold text-highlighted">{{ team.position.rank }}. Platz</span>
                      <span v-if="team.position" class="block text-xs text-muted">von {{ team.position.total }}</span>
                    </span>
                    <UIcon name="i-lucide-chevron-right" aria-hidden="true" class="size-4 shrink-0 text-muted group-hover:text-primary" />
                    <span
                      aria-hidden="true"
                      class="flex min-h-5 basis-full flex-wrap items-center justify-between gap-2 text-sm text-toned tabular-nums"
                    >
                      <template v-if="team.summary">
                        <span>{{ team.summary.played }} {{ team.summary.played === 1 ? 'Spiel' : 'Spiele' }}</span>
                        <span v-if="team.summary.recent.length" class="flex gap-1">
                          <UBadge
                            v-for="(result, index) in team.summary.recent"
                            :key="index"
                            :color="leagueOutcomeBadges[result].color"
                            :title="index === team.summary.recent.length - 1 ? `Letztes Spiel – ${leagueOutcomeBadges[result].label}` : leagueOutcomeBadges[result].label"
                            :variant="leagueOutcomeBadges[result].variant"
                            class="relative size-5 justify-center rounded-sm p-0 last:after:absolute last:after:inset-x-1 last:after:-bottom-1.5 last:after:h-0.5 last:after:rounded-full last:after:bg-(--ui-text-muted)"
                            :class="leagueOutcomeBadges[result].class"
                          >
                            {{ leagueOutcomeBadges[result].label[0] }}
                          </UBadge>
                        </span>
                      </template>
                    </span>
                  </ULink>
                </li>
              </ul>
            </UCard>
          </section>
          <p v-if="hasRecentResults" class="-mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted lg:col-span-3">
            <span v-for="outcome in leagueOutcomeBadges" :key="outcome.label"><strong>{{ outcome.label[0] }}</strong> {{ outcome.label }}</span>
          </p>
        </div>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
