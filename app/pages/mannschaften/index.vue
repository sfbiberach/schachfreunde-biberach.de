<script setup lang="ts">
import type { LeagueSchedule, WeekFixture } from '~~/shared/types/clubPulse'
import type { LeagueDirectoryEntry } from '~~/shared/types/league'
import { currentLeagueSeason } from '~~/shared/constants/league'

interface Directory {
  positions: Record<string, LeagueDirectoryEntry>
  games: WeekFixture[]
  season: string
  complete?: boolean
  schedule?: Pick<LeagueSchedule, 'incomplete' | 'unavailableTeams' | 'staleTeams'>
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
const [{ data: page, error: pageError }, { data: teams, error: teamError }] = await Promise.all([
  usePageContent({ collection: 'page', path: '/mannschaften' }),
  useAsyncData('team-directory', () =>
    queryCollection('team').where('published', '=', true).select('stem', 'path', 'title', 'league').all().then(entries => entries.sort(compareTeamStems))),
])

checkPageLoad(pageError.value || teamError.value)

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
  timeout: 12_000,
  retry: 0,
})
async function refreshDirectory() {
  if (status.value === 'pending') {
    return
  }
  await loadDirectory()
  const response = fresh.value
  const season = currentLeagueSeason()
  if (directory.value?.season !== season) {
    directory.value = null
  }
  if (response?.season === season && response.positions && Array.isArray(response.games)) {
    directory.value = response
  }
}
onMounted(() => {
  initial.value = null
  if (needsRefresh || directory.value?.season !== currentLeagueSeason()) {
    void refreshDirectory()
  }
})
const directoryNotice = computed(() => {
  if (status.value === 'error' || (status.value === 'success' && !directory.value)) {
    return directory.value ? 'Die angezeigten Daten konnten nicht aktualisiert werden.' : 'Die Mannschaftsdaten konnten nicht geladen werden.'
  }
  if (status.value === 'idle') {
    return
  }
  return scheduleAvailability(directory.value?.schedule, teams.value ?? [])
})

const rankedTeams = computed(() => (teams.value ?? []).map((team) => {
  const position = directory.value?.positions[team.path]
  return position && position.season === team.league?.season
    ? { ...team, position, summary: position.summary }
    : { ...team, position: undefined, summary: undefined }
}))
const teamGroups = computed(() => [
  { label: 'Erwachsene', wide: true, entries: rankedTeams.value.filter(team => !team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
  { label: 'Jugend', wide: false, entries: rankedTeams.value.filter(team => team.path.startsWith('/mannschaften/mannschaft-jugend-')) },
].filter(group => group.entries.length))

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Spielbetrieb', teamDirectory: true })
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
          :pending="(needsRefresh && status === 'idle') || status === 'pending'"
          :notice="directoryNotice"
          class="mb-12 sm:mb-16"
          @retry="refreshDirectory"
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
              <ul class="team-group grid flex-1 auto-rows-fr sm:grid-cols-2" :class="{ 'lg:grid-cols-1': !group.wide }">
                <li
                  v-for="team in group.entries"
                  :key="team.path"
                  class="@container min-w-0 border-default not-first:border-t sm:even:border-s sm:nth-2:border-t-0"
                  :class="{ 'lg:even:border-s-0 lg:nth-2:border-t': !group.wide }"
                >
                  <ULink
                    :to="teamLink(team.path)"
                    :aria-labelledby="team.stem"
                    :aria-describedby="`league-${team.stem} summary-${team.stem}`"
                    class="group flex h-full flex-wrap items-center gap-x-1 gap-y-2 px-3 py-4 text-start hover:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @xs:gap-3 @xs:p-5"
                  >
                    <span class="min-w-0 flex-1 wrap-anywhere @max-[17rem]:basis-full">
                      <span :id="team.stem" class="block font-semibold text-highlighted group-hover:text-primary @max-[20rem]:text-[0.9375rem]">{{ team.title }}</span>
                      <span :id="`league-${team.stem}`" class="mt-1 block text-sm text-muted">
                        {{ team.league?.competition }}
                        <span v-if="team.position" class="sr-only">
                          · {{ team.position.rank }}. Platz von {{ team.position.total }} Teams
                          · nuLiga · Stand: {{ formatLeagueDateTime(team.position.fetchedAt) }}
                        </span>
                      </span>
                    </span>
                    <span aria-hidden="true" class="min-w-18 shrink-0 self-start text-end tabular-nums @max-[17rem]:me-auto @max-[17rem]:text-start">
                      <span v-if="team.position" class="block text-base leading-6 font-semibold text-highlighted">{{ team.position.rank }}. Platz</span>
                      <span v-if="team.position" class="block text-xs text-muted">von {{ team.position.total }}</span>
                    </span>
                    <UIcon name="i-lucide-chevron-right" aria-hidden="true" class="size-4 shrink-0 text-muted group-hover:text-primary" />
                    <span :id="`summary-${team.stem}`" class="min-h-11 basis-full self-end text-sm tabular-nums">
                      <template v-if="team.summary">
                        <span class="block text-toned">{{ formatLeagueRecordHeading(team.summary) }}</span>
                        <span v-if="team.summary.record" class="mt-1 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm text-muted @max-[20rem]:gap-x-4 @max-[20rem]:text-xs">
                          <span class="flex min-w-[3.75em] items-baseline gap-1.5">
                            <strong class="text-sm font-semibold text-highlighted">{{ team.summary.record.wins }}</strong>
                            {{ team.summary.record.wins === 1 ? 'Sieg' : 'Siege' }}
                          </span>
                          <span class="flex min-w-[3.75em] items-baseline gap-1.5">
                            <strong class="text-sm font-semibold text-highlighted">{{ team.summary.record.draws }}</strong>
                            Remis
                          </span>
                          <span class="flex items-baseline gap-1.5">
                            <strong class="text-sm font-semibold text-highlighted">{{ team.summary.record.losses }}</strong>
                            {{ team.summary.record.losses === 1 ? 'Niederlage' : 'Niederlagen' }}
                          </span>
                        </span>
                      </template>
                    </span>
                  </ULink>
                </li>
              </ul>
            </UCard>
          </section>
        </div>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>

<style scoped>
.team-group {
  background-image: radial-gradient(
    ellipse 90% 168px at 85% -25px,
    color-mix(in srgb, var(--ui-primary) 8%, transparent),
    transparent 90%
  );
}
</style>
